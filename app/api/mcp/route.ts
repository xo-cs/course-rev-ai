// "Tari anywhere": a remote, read-only MCP server over the CourseRevAI catalog and reviews.
// Streamable HTTP via mcp-handler (MCP SDK v2). Stateless: nothing about the caller is stored.
import { createMcpHandler } from "mcp-handler";
import { z } from "zod";
import { courseReviews, searchCourses } from "@/lib/agentTools";
import { courses, getCourse, programs } from "@/lib/catalog";
import { classEvents, nextMonday, toIcs } from "@/lib/ics";
import { buildPlans } from "@/lib/planner";
import { clientIp, rateLimit } from "@/lib/rateLimit";
import { findAllClashes, type Scheduled } from "@/lib/schedule";
import type { Course, Day } from "@/lib/types";
import { MAX_CREDITS, remarkProblem, validateProposals } from "@/lib/validators";

export const maxDuration = 30;

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const json = (v: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(v, null, 1) }] });
const fail = (message: string) => ({ content: [{ type: "text" as const, text: message }], isError: true });
const r1 = (v: number | null) => (v == null ? null : Math.round(v * 10) / 10);

/** Course by id, else by name (exact, then contains). Same name twice: prefer the non-track offering. */
function resolveCourse(idOrName: string): Course | undefined {
  const byId = getCourse(idOrName.trim());
  if (byId) return byId;
  const q = idOrName.trim().toLowerCase();
  const pick = (list: Course[]) => list.sort((a, b) => Number(Boolean(a.track)) - Number(Boolean(b.track)))[0];
  return pick(courses.filter((c) => c.name.toLowerCase() === q)) ?? pick(courses.filter((c) => c.name.toLowerCase().includes(q)));
}

function resolveProgram(p?: string | null) {
  if (!p) return null;
  const q = p.toLowerCase();
  if (q === "ge" || q.includes("general")) return programs.find((x) => /general education/i.test(x)) ?? null;
  if (q === "ai" || q.includes("big data")) return programs.find((x) => /ai & big data/i.test(x)) ?? null;
  return programs.find((x) => x.toLowerCase() === q) ?? programs.find((x) => x.toLowerCase().includes(q)) ?? null;
}

const sectionList = z
  .array(z.object({ course_id: z.string().describe("Course id from search_courses, e.g. ai-operating-system"), section: z.string().describe('Section number, e.g. "002"') }))
  .min(1)
  .max(12);

const icsUrl = (base: string, sections: { course_id: string; section: string }[], start: string, weeks: number) =>
  `${base}/api/ics?s=${encodeURIComponent(sections.map((s) => `${s.course_id}:${s.section}`).join(","))}&start=${start}&weeks=${weeks}`;

function baseUrl(req: Request) {
  const u = new URL(req.url);
  const host = req.headers.get("x-forwarded-host") ?? u.host;
  const proto = req.headers.get("x-forwarded-proto") ?? u.protocol.replace(":", "");
  return `${proto}://${host}`;
}

function makeHandler(base: string) {
  return createMcpHandler(
    (server) => {
      server.registerTool(
        "search_courses",
        {
          title: "Search courses",
          description:
            "Search the Woosong University course catalog (Spring 2025 timetable, 207 courses, 14 programs) with student review stats. " +
            "Use it to find candidate courses before planning. All filters are optional and combine with AND. " +
            "Returns course ids (needed by the other tools), program, type, credits, target years, average quality/difficulty/workload (1-5) and every section with its schedule and eligibility remark.",
          inputSchema: z.object({
            query: z.string().max(120).optional().describe("Words to match in the course name or professor, e.g. 'operating system' or 'Python'"),
            program: z.string().optional().describe(`Program name or 'GE' for General Education. Programs: ${programs.join("; ")}`),
            year: z.number().int().min(1).max(4).optional().describe("Student year (1-4); keeps courses targeted at that year"),
            type: z.enum(["Basic", "Core", "Advanced", "Focus", "GE", "Track", "Major"]).optional().describe("Course type"),
            days: z.array(z.enum(DAYS)).optional().describe("Only sections that meet on these days, e.g. ['Mon','Wed']"),
            free_days: z.array(z.enum(DAYS)).optional().describe("Days that must stay free, e.g. ['Fri']"),
            english_only: z.boolean().optional().describe("Hide courses taught in Korean"),
            max_workload: z.number().min(1).max(5).optional().describe("Maximum average workload from reviews (1 light - 5 heavy)"),
            limit: z.number().int().min(1).max(30).optional().describe("Max results (default 10)"),
          }),
          annotations: { readOnlyHint: true, openWorldHint: false },
        },
        async (a) => {
          const res = searchCourses(
            {
              query: a.query,
              program: a.program ? (resolveProgram(a.program) ?? a.program) : null,
              year: a.year ?? null,
              type: a.type ?? null,
              days: a.days as Day[] | undefined,
              freeDays: a.free_days as Day[] | undefined,
              englishOnly: a.english_only,
              maxWorkload: a.max_workload ?? null,
            },
            a.limit ?? 10,
          );
          return json({
            total_matches: res.total,
            data_note: "Spring 2025 timetable. Many reviews are sample reviews written for the CourseRevAI demo.",
            courses: res.hits.map((h) => ({ ...h, quality: r1(h.quality), difficulty: r1(h.difficulty), workload: r1(h.workload) })),
          });
        },
      );

      server.registerTool(
        "get_course_reviews",
        {
          title: "Get course reviews",
          description:
            "Student reviews of one course with summary stats: average quality, difficulty and workload (1-5), percent who would take it again, top tags, and up to 20 review texts. " +
            "Reviewer identities are never included. Accepts a course id or a course name.",
          inputSchema: z.object({
            course: z.string().min(2).max(160).describe("Course id (e.g. ai-computer-vision) or name (e.g. 'Computer Vision')"),
            limit: z.number().int().min(1).max(20).optional().describe("Max review texts (default 10)"),
          }),
          annotations: { readOnlyHint: true, openWorldHint: false },
        },
        async ({ course, limit }) => {
          const c = resolveCourse(course);
          if (!c) return fail(`No course matches "${course}" in the Spring 2025 catalog. Try search_courses.`);
          const r = courseReviews(c.id)!;
          return json({
            course: { id: c.id, name: c.name, program: c.program, type: c.type, credits: c.credits, professors: c.professors },
            stats: { ...r.stats, quality: r1(r.stats.quality), difficulty: r1(r.stats.difficulty), workload: r1(r.stats.workload) },
            reviews: r.reviews.slice(0, limit ?? 10).map((x) => ({
              quality: x.rating,
              difficulty: x.difficulty,
              workload: x.workload,
              would_take_again: x.wouldRecommend,
              professor: x.professor,
              semester: x.semester,
              tags: x.tags,
              text: x.text,
              sample: Boolean(x.isSample),
            })),
          });
        },
      );

      server.registerTool(
        "check_timetable",
        {
          title: "Check timetable",
          description:
            "Check a list of course sections for timetable clashes, eligibility remarks (e.g. '2025 Freshman ONLY') and the credit limit (" +
            MAX_CREDITS +
            "). Clashes are computed in code, exactly like the CourseRevAI app. Also returns weekly calendar events for the sections.",
          inputSchema: z.object({
            sections: sectionList,
            year: z.number().int().min(1).max(4).optional().describe("Student year, to check year-restricted remarks"),
          }),
          annotations: { readOnlyHint: true, openWorldHint: false },
        },
        async ({ sections, year }) => {
          const list: (Scheduled & { credits: number | null })[] = [];
          const unknown: string[] = [];
          for (const s of sections) {
            const c = getCourse(s.course_id);
            const sec = c?.sections.find((x) => x.section === s.section);
            if (c && sec) list.push({ courseId: c.id, name: c.name, section: sec.section, slots: sec.slots, credits: c.credits });
            else unknown.push(`${s.course_id} ${s.section}`);
          }
          const clashes = findAllClashes(list).map((c) => `${c.a.name} (${c.a.section}) and ${c.b.name} (${c.b.section}) overlap on ${c.day} ${c.start}-${c.end}`);
          const remarks = list
            .map((x) => {
              const sec = getCourse(x.courseId)!.sections.find((s) => s.section === x.section)!;
              const p = remarkProblem(sec, year ?? null);
              return p ? `${x.name} (${x.section}): ${p}` : null;
            })
            .filter(Boolean);
          const credits = list.reduce((n, x) => n + (x.credits ?? 0), 0);
          const okSections = list.map((x) => ({ course_id: x.courseId, section: x.section }));
          return json({
            ok: !clashes.length && !remarks.length && !unknown.length && credits <= MAX_CREDITS,
            clashes,
            eligibility_problems: remarks,
            unknown_sections: unknown,
            total_credits: credits,
            over_credit_limit: credits > MAX_CREDITS,
            ics_download: okSections.length ? icsUrl(base, okSections, nextMonday(), 16) : null,
          });
        },
      );

      server.registerTool(
        "plan_semester",
        {
          title: "Plan a semester",
          description:
            "Build up to 3 clash-free semester plans in code (the same planner as the CourseRevAI app), from the student's major courses for their year plus General Education. " +
            "Every plan is re-checked by the validators (clashes, eligibility remarks, credit limit, day off). Each plan includes weekly calendar events (first date, time, weekly RRULE, room) " +
            "ready to add to a calendar, and an .ics download link. Nothing is stored.",
          inputSchema: z.object({
            program: z.string().describe(`The student's program, e.g. 'AI & Big Data'. Programs: ${programs.join("; ")}`),
            year: z.number().int().min(1).max(4).describe("Student year (1-4)"),
            credits: z.union([z.literal(12), z.literal(15), z.literal(18), z.literal(21)]).optional().describe("Target credits (default 15)"),
            day_off: z.enum(["none", "Mon", "Fri"]).optional().describe("Keep Monday or Friday free (default none)"),
            style: z.enum(["light", "balanced", "challenging"]).optional().describe("light = low workload, challenging = harder courses (default balanced)"),
            exclude_course_ids: z.array(z.string()).max(60).optional().describe("Courses already taken or planned"),
            start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe("First week of classes for the calendar events, YYYY-MM-DD (default: next Monday)"),
            weeks: z.number().int().min(1).max(20).optional().describe("Number of weeks for the recurring events (default 16)"),
          }),
          annotations: { readOnlyHint: true, openWorldHint: false },
        },
        async (a) => {
          const program = resolveProgram(a.program);
          if (!program) return fail(`Unknown program "${a.program}". Programs: ${programs.join("; ")}`);
          const prefs = { credits: a.credits ?? 15, dayOff: a.day_off ?? "none", style: a.style ?? "balanced" } as const;
          const res = buildPlans({ program, year: a.year, prefs, exclude: a.exclude_course_ids ?? [] });
          if (!res.ok) return json({ ok: false, message: res.message });
          const start = a.start_date ?? nextMonday();
          const weeks = a.weeks ?? 16;
          const plans = res.plans
            .filter(
              (p) =>
                validateProposals(
                  p.items.map((x) => ({ courseId: x.courseId, section: x.section })),
                  { year: a.year, myCourses: [], days: { off: prefs.dayOff === "none" ? [] : [prefs.dayOff], only: [] } },
                ).ok,
            )
            .map((p) => {
              const sections = p.items.map((x) => ({ course_id: x.courseId, section: x.section }));
              return {
                plan: p.id,
                summary: p.tradeoff,
                credits: p.credits,
                avg_quality: r1(p.quality),
                avg_workload: r1(p.workload),
                days_on_campus: p.days,
                validation: "0 clashes, remarks OK, within credit limit" + (prefs.dayOff !== "none" ? `, ${prefs.dayOff} free` : ""),
                courses: p.items.map((x) => ({ course_id: x.courseId, name: x.name, section: x.section, professor: x.professor, room: x.room, schedule: x.scheduleText, credits: x.credits })),
                calendar_events: classEvents(p.items.map((x) => ({ courseId: x.courseId, section: x.section })), start, weeks).events,
                ics_download: icsUrl(base, sections, start, weeks),
              };
            });
          return json({ ok: plans.length > 0, program, year: a.year, preferences: prefs, timezone: "Asia/Seoul", plans });
        },
      );

      server.registerTool(
        "export_timetable_ics",
        {
          title: "Export timetable (.ics)",
          description:
            "Turn a list of sections into weekly recurring calendar events (Asia/Seoul) and an iCalendar (.ics) file. Returns the events (for adding with a calendar tool), " +
            "the .ics text, and a download link that works in any calendar app. Sections with a TBA schedule are listed as skipped.",
          inputSchema: z.object({
            sections: sectionList,
            start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe("First week of classes, YYYY-MM-DD (default: next Monday)"),
            weeks: z.number().int().min(1).max(20).optional().describe("Number of weeks (default 16)"),
          }),
          annotations: { readOnlyHint: true, openWorldHint: false },
        },
        async ({ sections, start_date, weeks }) => {
          const start = start_date ?? nextMonday();
          const w = weeks ?? 16;
          const { events, skipped } = classEvents(
            sections.map((s) => ({ courseId: s.course_id, section: s.section })),
            start,
            w,
          );
          if (!events.length) return fail(`No schedulable sections. ${skipped.join("; ")}`);
          return json({ timezone: "Asia/Seoul", start_date: start, weeks: w, events, skipped, ics_download: icsUrl(base, sections, start, w), ics: toIcs(events) });
        },
      );
    },
    {
      serverInfo: { name: "tari-courserevai", version: "1.0.0" },
      instructions:
        "Tari is the course buddy of CourseRevAI (Woosong University). Data: the Spring 2025 international HUB timetable (207 courses) and student reviews (many are demo samples). " +
        "Typical flow: search_courses → get_course_reviews → plan_semester or check_timetable → export_timetable_ics. Never invent courses: only use ids returned by these tools. " +
        "To put a plan in the user's calendar, create one weekly recurring event per item in calendar_events (start, end, timezone, rrule, location).",
    },
  );
}

async function handle(req: Request) {
  const rl = rateLimit(`mcp:${clientIp(req)}`, 60, 60_000);
  if (!rl.ok) {
    return Response.json(
      { jsonrpc: "2.0", error: { code: -32000, message: `Rate limit: 60 requests per minute. Try again in ${rl.retryAfter}s.` }, id: null },
      { status: 429, headers: { "retry-after": String(rl.retryAfter) } },
    );
  }
  return makeHandler(baseUrl(req))(req);
}

export { handle as GET, handle as POST, handle as DELETE };
