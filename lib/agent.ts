// Tari's agent loop for /api/chat. Every step is a real tool run, streamed to the client as it happens:
//   read_plan → [get_course_reviews] → [search_courses] → [check_timetable] → [read_registration_notes]
//   → write_answer (LLM draft) → validate_proposals (code) → self_correct + write_answer again (max 2 retries)
//   → verify_courses → stream the final answer.
// The final answer never contains an Add proposal that fails a validator.
import "server-only";
import { checkSections, courseReviews, describeFilters, filtersFromMessage, searchCourses, searchNotes } from "./agentTools";
import { buildSystemPrompt, type ChatContextInput } from "./broddyPrompt";
import { courses, getCourse } from "./catalog";
import { LlmUnavailableError, streamText, type LlmMessage } from "./llm";
import { findAllClashes, type Scheduled } from "./schedule";
import { TOKEN_RE, type ChatEvent } from "./tokens";
import type { TraceStep } from "./trace";
import { parseDayPrefs, parseYear, passingAlternatives, validateProposals, type Proposal, type ValidationContext } from "./validators";

const MAX_RETRIES = 2;
const OVERLOADED = "I'm a bit overloaded, try again in a few seconds.";

type Send = (e: ChatEvent) => void;

export function tracer(send: Send) {
  let n = 0;
  return async function step<T>(tool: string, input: string, fn: () => T | Promise<T>, summarize: (r: T) => { result: string; status?: TraceStep["status"] }) {
    const id = `s${++n}`;
    send({ t: "step", step: { id, tool, input, status: "running" } });
    const t0 = performance.now();
    try {
      const r = await fn();
      const { result, status = "ok" } = summarize(r);
      send({ t: "step", step: { id, tool, input, status, result, ms: performance.now() - t0 } });
      return r;
    } catch (e) {
      send({ t: "step", step: { id, tool, input, status: "fail", result: e instanceof LlmUnavailableError ? "all AI models are busy" : "failed", ms: performance.now() - t0 } });
      throw e;
    }
  };
}

const q1 = (v: number | null) => (v == null ? "–" : v.toFixed(1));

/** Courses named in the message (by name). Same name twice (e.g. a track offering): keep the student's program / non-track one. */
function mentionedCourses(text: string, program: string | null) {
  const t = text.toLowerCase();
  const rank = (c: (typeof courses)[number]) => (program && c.program === program ? 0 : 1) + (c.track ? 2 : 0);
  const byName = new Map<string, (typeof courses)[number]>();
  for (const c of courses) {
    if (c.name.length < 4 || !t.includes(c.name.toLowerCase())) continue;
    const key = c.name.toLowerCase();
    const prev = byName.get(key);
    if (!prev || rank(c) < rank(prev)) byName.set(key, c);
  }
  return [...byName.values()].slice(0, 4);
}

function proposalsIn(text: string): Proposal[] {
  const out: Proposal[] = [];
  for (const m of text.matchAll(TOKEN_RE)) if (m[1] && m[3]) out.push({ courseId: m[2], section: m[3] });
  return out.filter((p, i) => out.findIndex((x) => x.courseId === p.courseId && x.section === p.section) === i);
}

async function draft(system: string, messages: LlmMessage[]) {
  let text = "";
  let model = "";
  for await (const ev of streamText({ label: "chat", system, messages })) {
    if (ev.type === "provider") model = `${ev.provider}/${ev.model}`;
    else text += ev.text;
  }
  return { text, model };
}

export async function runAgent(input: ChatContextInput, messages: LlmMessage[], send: Send): Promise<string | null> {
  const step = tracer(send);
  const latest = input.latestMessage;
  const p = input.profile;

  // 1. The student's plan.
  const mine: (Scheduled & { credits: number | null })[] = [];
  for (const m of input.myCourses) {
    const c = getCourse(m.courseId);
    const s = c?.sections.find((x) => x.section === m.section);
    if (c && s) mine.push({ courseId: c.id, name: c.name, section: s.section, slots: s.slots, credits: c.credits });
  }
  await step(
    "read_plan",
    [p.program, p.year ? `year ${p.year}` : null].filter(Boolean).join(", ") || "profile not set",
    () => ({ n: mine.length, credits: mine.reduce((s, m) => s + (m.credits ?? 0), 0), clashes: findAllClashes(mine).length }),
    (r) => ({ result: `${r.n} section${r.n === 1 ? "" : "s"} · ${r.credits} cr · ${r.clashes ? `${r.clashes} clash${r.clashes === 1 ? "" : "es"}` : "no clashes"}` }),
  );

  const tools: string[] = [];

  // 2. Reviews of the attached / named courses.
  const focus = [...new Map([...(input.courseId ? [getCourse(input.courseId)!] : []), ...mentionedCourses(latest, p.program)].map((c) => [c.id, c])).values()];
  for (const c of focus.slice(0, 3)) {
    const r = await step(
      "get_course_reviews",
      c.name,
      () => courseReviews(c.id, input.userReviews),
      (r) => ({ result: r?.stats.count ? `${r.stats.count} reviews · Q ${q1(r.stats.quality)} D ${q1(r.stats.difficulty)} W ${q1(r.stats.workload)}` : "no reviews yet" }),
    );
    if (r && c.id !== input.courseId) {
      tools.push(
        `Reviews of ${c.name} [${c.id}] (${r.stats.count}; quality ${q1(r.stats.quality)}, difficulty ${q1(r.stats.difficulty)}, workload ${q1(r.stats.workload)}, would take again ${r.stats.wouldTakeAgain ?? "–"}%):\n${r.reviews
          .slice(0, 8)
          .map((x) => `  - Q${x.rating} D${x.difficulty} W${x.workload} tags: ${x.tags.join(", ") || "-"} | "${x.text}"`)
          .join("\n")}`,
      );
    }
  }

  // 3. Search the catalog when the message asks for options.
  const filters = filtersFromMessage(latest, p);
  const meaningful = Object.keys(filters).some((k) => k !== "query") || (filters.query && !focus.length && /suggest|recommend|which|what .*(course|class|take)|find|looking for|any .*course|추천|посовет/i.test(latest));
  let candidates: string[] = [];
  if (meaningful) {
    const res = await step(
      "search_courses",
      `${courses.length} courses · ${describeFilters(filters)}`,
      () => searchCourses(filters, 15),
      (r) => ({ result: `${r.total} candidate${r.total === 1 ? "" : "s"}${r.total > 15 ? " (top 15 kept)" : ""}` }),
    );
    candidates = res.hits.map((h) => h.id);
    if (res.hits.length)
      tools.push(
        `search_courses (${describeFilters(filters)}), best first:\n${res.hits
          .map((h) => `  - [${h.id}] ${h.program}, ${h.type}, ${h.credits ?? "?"}cr, Q${q1(h.quality)} D${q1(h.difficulty)} W${q1(h.workload)} n${h.reviews}`)
          .join("\n")}`,
      );
    else tools.push(`search_courses (${describeFilters(filters)}): no courses match.`);
  }

  // 4. Timetable check for everything in play.
  const year = p.year ?? parseYear(latest);
  const toCheck = [...new Set([...focus.map((c) => c.id), ...candidates.slice(0, 8)])];
  if (toCheck.length) {
    const checks = await step(
      "check_timetable",
      `${toCheck.length} course${toCheck.length === 1 ? "" : "s"} vs My Courses`,
      () => checkSections(toCheck, mine, year),
      (r) => {
        const fit = r.filter((x) => !x.inPlan && !x.clashes.length && !x.remark).length;
        return { result: `${r.length} sections → ${fit} fit, ${r.filter((x) => x.clashes.length).length} clash, ${r.filter((x) => x.remark).length} restricted` };
      },
    );
    tools.push(
      `check_timetable (computed by the app; use these, never compute clashes yourself):\n${checks
        .map((x) => `  - [${x.courseId}] section ${x.section} (${x.schedule}): ${x.inPlan ? "IN MY COURSES" : x.clashes.length ? `CLASHES with ${x.clashes.join("; ")}` : "fits"}${x.remark ? ` | NOT ELIGIBLE: ${x.remark}` : ""}`)
        .join("\n")}`,
    );
  }

  // 5. Registration notes for rule questions.
  const notes = searchNotes(latest);
  if (notes) {
    await step("read_registration_notes", notes.terms.join(", "), () => notes, (r) => ({ result: `${r.lines.length} matching line${r.lines.length === 1 ? "" : "s"}` }));
  }

  // 6. Draft → validate → self-correct.
  const ctx: ValidationContext = { year, myCourses: mine, days: parseDayPrefs(latest) };
  const toolText = tools.join("\n\n");
  let feedback: string | undefined;
  let text = "";
  let rejected: { proposal: Proposal; message: string }[] = [];

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    const system = buildSystemPrompt(input, { tools: toolText, feedback });
    let d: { text: string; model: string };
    try {
      d = await step(
        "write_answer",
        attempt ? `retry ${attempt}/${MAX_RETRIES}` : "drafting",
        () => draft(system, messages),
        (r) => {
          const n = proposalsIn(r.text).length;
          return { result: `${r.model.split("/").pop()} · ${n ? `${n} Add proposal${n === 1 ? "" : "s"}` : "no Add proposals"}` };
        },
      );
    } catch (e) {
      if (!(e instanceof LlmUnavailableError)) console.error("[tari] draft failed", e);
      if (text) break; // keep the previous draft (its failing proposals get removed below)
      send({ t: "error", v: OVERLOADED });
      return null;
    }
    text = d.text;
    send({ t: "meta", provider: d.model.split("/")[0], model: d.model.split("/").slice(1).join("/") });

    const proposals = proposalsIn(text);
    if (!proposals.length) {
      rejected = [];
      break;
    }
    const v = await step(
      "validate_proposals",
      `${proposals.length} proposal${proposals.length === 1 ? "" : "s"} · ${ctx.days.off.length || ctx.days.only.length ? "clash, remarks, credits, days" : "clash, remarks, credits"}`,
      () => validateProposals(proposals, ctx),
      (r) => (r.ok ? { result: "all checks passed" } : { result: r.failures.map((f) => f.message).join("; "), status: "fail" }),
    );
    rejected = v.failures;
    if (v.ok) break;
    if (attempt === MAX_RETRIES) break;

    // Self-correct: tell the model what failed and which sections would pass.
    const alts = v.failures.flatMap((f) => passingAlternatives(f.proposal.courseId, ctx, proposals).slice(0, 2));
    await step(
      "self_correct",
      `retry ${attempt + 1}/${MAX_RETRIES}`,
      () => alts,
      (a) => ({
        status: "retry",
        result: a.length ? `try ${a.map((x) => `${getCourse(x.courseId)?.name} ${x.section} (${x.scheduleText})`).join(", ")}` : "ask for options that pass every check",
      }),
    );
    feedback = [
      "Your previous draft was checked by the app's validators and REJECTED:",
      ...v.failures.map((f) => `- [[add:${f.proposal.courseId}:${f.proposal.section}]] → ${f.message}`),
      alts.length
        ? `Sections that pass every check: ${alts.map((x) => `[[add:${x.courseId}:${x.section}]] (${x.scheduleText})`).join(", ")}.`
        : "No other section of those courses passes; suggest different courses (from the tool results) or explain plainly.",
      "Rewrite your whole answer. Do NOT offer the rejected Add buttons. Briefly tell the student why the original choice doesn't work (one line), then offer what passes.",
      `Previous draft (for reference, do not repeat it as is):\n"""${text.slice(0, 2500)}"""`,
    ].join("\n");
  }

  // Never ship a failing proposal: turn rejected Add buttons into plain course chips and say why.
  if (rejected.length) {
    for (const r of rejected) text = text.split(`[[add:${r.proposal.courseId}:${r.proposal.section}]]`).join(`[[${r.proposal.courseId}]]`);
    text += `\n\n(I removed an Add button that didn't pass my checks: ${rejected.map((r) => r.message).join("; ")}.)`;
  }

  // 7. Verify every course mention against the catalog (the chips' Verified mark).
  const mentions = [...text.matchAll(TOKEN_RE)];
  await step(
    "verify_courses",
    `${mentions.length} mention${mentions.length === 1 ? "" : "s"}`,
    () => mentions.filter((m) => !getCourse(m[2])).length,
    (bad) => ({ result: bad ? `${mentions.length - bad} verified · ${bad} unknown dropped` : `${mentions.length} verified in the catalog` }),
  );
  return text;
}
