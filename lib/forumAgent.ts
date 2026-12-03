// Tari answering an @mention in a forum thread. Grounded only in our data, every step traced:
//   read_thread → search_forum → [search_courses] → [read_registration_notes] → write_answer
//   → check_sources (code) → [self_correct + write_answer again, once].
import "server-only";
import { tracer } from "./agent";
import { describeFilters, filtersFromMessage, searchCourses, searchNotes } from "./agentTools";
import { searchForum } from "./forum";
import type { ForumPost, ForumReply } from "./forumTypes";
import { generateJson } from "./llm";
import type { ChatEvent } from "./tokens";
import type { TraceStep } from "./trace";

type Source = NonNullable<ForumReply["sources"]>[number];

const SYSTEM = `You are Tari, the friendly course and campus buddy in a university students' forum (Woosong University, Daejeon).
Answer the question in the thread using ONLY the context below (forum posts from students, course data, registration notes).
Rules:
- Short and practical: 2 to 5 sentences, plain text, no markdown headings.
- Only state facts that appear in the context. If the context doesn't answer it, say so honestly and suggest who to ask (e.g. the international office) without inventing details like dates, prices or phone numbers.
- Sample posts are examples written for the demo: you may use them, but say "a sample post says" when you rely on one.
- Never judge people. Never give legal or medical certainty; point to the official office for visa/health rules.
- Reply in the same language as the question.
- In "used_sources" list the ids (exactly as given, e.g. "post:s_qa1", "course:ai-c-programming-language", "notes") of the context items you actually used.`;

const COURSE_Q = /\bcourse|class|lecture|professor|credit|\bge\b|general education|registration|timetable|semester|교양|수업|강의/i;

export async function runForumTari(post: ForumPost, replies: ForumReply[], askerText: string, send: (e: ChatEvent) => void) {
  const steps: TraceStep[] = [];
  const emit = (e: ChatEvent) => {
    if (e.t === "step") {
      const i = steps.findIndex((s) => s.id === e.step.id);
      if (i >= 0) steps[i] = e.step;
      else steps.push(e.step);
    }
    send(e);
  };
  const step = tracer(emit);
  const question = `${post.title}\n${post.text}\n${askerText}`.replace(/@(tari|타리|тари)(?=$|[\s.,!?:;])/giu, "").trim();

  // 1. The thread itself.
  const thread = await step("read_thread", `"${post.title.slice(0, 40)}"`, () => replies.filter((r) => !r.isTari), (r) => ({ result: `${r.length} repl${r.length === 1 ? "y" : "ies"}${post.solved ? ", marked solved" : ""}` }));

  // 2. Other students' posts on any board.
  const related = await step("search_forum", `"${question.split("\n")[0].slice(0, 40)}"`, async () => (await searchForum(question, 6)).filter((p) => p.id !== post.id), (r) => ({ result: r.length ? `${r.length} related post${r.length === 1 ? "" : "s"}` : "nothing related" }));

  // 3. Course data, only for course questions.
  let courseHits: ReturnType<typeof searchCourses>["hits"] = [];
  if (COURSE_Q.test(question)) {
    const f = filtersFromMessage(question, { program: null, year: null });
    courseHits = await step("search_courses", describeFilters(f), () => searchCourses(f, 6).hits, (r) => ({ result: `${r.length} course${r.length === 1 ? "" : "s"}` }));
  }

  // 4. Registration notes.
  const notes = searchNotes(question);
  if (notes) await step("read_registration_notes", notes.terms.join(", "), () => notes.lines.slice(0, 12), (r) => ({ result: `${r.length} matching line${r.length === 1 ? "" : "s"}` }));

  const ctx: { id: string; text: string; source: Source }[] = [
    ...related.map((p) => ({
      id: `post:${p.id}`,
      text: `[post:${p.id}] (${p.board}${p.id.startsWith("s_") ? ", sample post" : ""}) ${p.topic ? `${p.topic}, rated ${p.rating}/5. ` : ""}${p.title}. ${p.text}${p.replies.length ? ` Replies: ${p.replies.map((r) => `${r.accepted ? "(accepted) " : ""}${r.text}`).join(" | ")}` : ""}`,
      source: { kind: "post" as const, id: p.id, label: p.topic ?? p.title },
    })),
    ...courseHits.map((c) => ({
      id: `course:${c.id}`,
      text: `[course:${c.id}] ${c.name} (${c.program}, ${c.type}, ${c.credits ?? "?"} credits). Quality ${c.quality?.toFixed(1) ?? "–"}, workload ${c.workload?.toFixed(1) ?? "–"}/5 from ${c.reviews} reviews. Sections: ${c.sections.map((s) => `${s.section} ${s.schedule}${s.remark ? ` (${s.remark})` : ""}`).join("; ")}`,
      source: { kind: "course" as const, id: c.id, label: c.name },
    })),
    ...(notes?.lines.length ? [{ id: "notes", text: `[notes] Registration notes: ${notes.lines.slice(0, 12).join(" ")}`, source: { kind: "notes" as const, id: "notes", label: "Registration notes" } }] : []),
  ];
  const known = new Set(ctx.map((c) => c.id));
  const context = [
    `Thread: ${post.title}\n${post.text}`,
    thread.length ? `Replies so far:\n${thread.map((r) => `- ${r.authorName}: ${r.text}`).join("\n")}` : "No replies yet.",
    ctx.length ? `Context:\n${ctx.map((c) => c.text).join("\n")}` : "Context: (nothing found in our data)",
    `The student asks: ${askerText.trim() || post.text}`,
  ].join("\n\n");

  const schema = { type: "object", properties: { answer: { type: "string" }, used_sources: { type: "array", items: { type: "string" } } }, required: ["answer", "used_sources"] };
  const write = (feedback = "") =>
    step("write_answer", feedback ? "with feedback" : `${ctx.length} context item${ctx.length === 1 ? "" : "s"}`, async () => (await generateJson<{ answer: string; used_sources: string[] }>({ label: "forum:tari", system: SYSTEM + feedback, messages: [{ role: "user", text: context }], schema })).data, (r) => ({ result: `${r.answer.split(/\s+/).length} words` }));

  let out = await write();
  // 5. Code check: cited sources must be real context items; the answer can't be empty.
  const check = (a: typeof out) => {
    const bad = a.used_sources.filter((s) => !known.has(s));
    const problems = [...(a.answer.trim().length < 20 ? ["the answer is empty"] : []), ...(bad.length ? [`unknown sources: ${bad.join(", ")}`] : [])];
    return problems;
  };
  let problems = await step("check_sources", `${out.used_sources.length} cited`, () => check(out), (p) => (p.length ? { result: p.join("; "), status: "retry" } : { result: "all sources are real" }));
  if (problems.length) {
    await step("self_correct", problems[0], () => problems, () => ({ result: "rewriting with feedback" }));
    out = await write(`\n\nYour previous answer had problems: ${problems.join("; ")}. Only cite these ids: ${[...known].join(", ") || "(none, then cite nothing)"}.`);
    problems = await step("check_sources", `${out.used_sources.length} cited`, () => check(out), (p) => (p.length ? { result: p.join("; "), status: "fail" } : { result: "all sources are real" }));
  }
  const sources = out.used_sources.filter((s) => known.has(s)).map((s) => ctx.find((c) => c.id === s)!.source);
  return { text: out.answer.trim(), sources, trace: steps };
}
