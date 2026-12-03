// Read-only tools Tari's agent runs before answering. Plain functions over the catalog and reviews,
// shared with the MCP server. Server only.
import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import { courses, getCourse, getSeedReviews, seedReviews } from "./catalog";
import { typeGroup } from "./courseUtils";
import { clashesWith, describeClash, type Scheduled } from "./schedule";
import { totalsByCourse } from "./stats";
import type { Course, Day, Review } from "./types";
import { parseDayPrefs, parseYear, remarkProblem, type DayPrefs } from "./validators";

const totals = totalsByCourse(seedReviews);

// ---------- search_courses ----------
export interface SearchFilters {
  query?: string;
  program?: string | null;
  year?: number | null;
  type?: string | null; // Basic, Core, Advanced, Focus, GE, Track, Major
  days?: Day[]; // must meet only on these days
  freeDays?: Day[]; // must not meet on these days
  englishOnly?: boolean;
  maxWorkload?: number | null;
}

export interface CourseHit {
  id: string;
  name: string;
  program: string;
  type: string;
  credits: number | null;
  years: number[];
  quality: number | null;
  difficulty: number | null;
  workload: number | null;
  reviews: number;
  sections: { section: string; professor: string; schedule: string; remark: string }[];
}

const STOP = new Set(
  "the a an and or for with what which who how can i me my is are be to of in on at about course courses class classes take taking want need good this that it do does any some give tell show find suggest recommend please year semester think students student".split(
    " ",
  ),
);

export function statsOf(id: string) {
  const t = totals[id];
  return t?.n ? { quality: t.q / t.n, difficulty: t.d / t.n, workload: t.w / t.n, reviews: t.n } : { quality: null, difficulty: null, workload: null, reviews: 0 };
}

export function toHit(c: Course): CourseHit {
  return {
    id: c.id,
    name: c.name,
    program: c.program,
    type: c.type,
    credits: c.credits,
    years: c.target_years,
    ...statsOf(c.id),
    sections: c.sections.map((s) => ({ section: s.section, professor: s.professor, schedule: s.schedule_text || "TBA", remark: s.remark })),
  };
}

const isGE = (c: Course) => /general education/i.test(c.program);

function matchesFilters(c: Course, f: SearchFilters) {
  if (f.program) {
    const p = f.program.toLowerCase();
    const want = p === "ge" || /general/.test(p) ? isGE(c) : c.program.toLowerCase().includes(p) || c.program_code.toLowerCase() === p;
    if (!want) return false;
  }
  if (f.type) {
    const g = typeGroup(c.type).toLowerCase();
    if (g !== f.type.toLowerCase() && !c.type.toLowerCase().startsWith(f.type.toLowerCase())) return false;
  }
  if (f.year && c.target_years.length && !c.target_years.includes(f.year)) return false;
  if (f.englishOnly && c.taught_in_korean) return false;
  if (f.maxWorkload != null) {
    const w = statsOf(c.id).workload;
    if (w != null && w > f.maxWorkload) return false;
  }
  if (f.days?.length || f.freeDays?.length) {
    const ok = c.sections.some(
      (s) => s.slots.length && s.slots.every((x) => (!f.days?.length || f.days.includes(x.day)) && !f.freeDays?.includes(x.day)),
    );
    if (!ok) return false;
  }
  return true;
}

/** Keyword + filter search. Returns ranked hits (best first). */
export function searchCourses(f: SearchFilters, limit = 25): { total: number; hits: CourseHit[] } {
  const words = (f.query ?? "")
    .toLowerCase()
    .split(/[^\p{L}\p{N}&+#]+/u)
    .filter((w) => w.length >= 2 && !STOP.has(w));
  const scored: { c: Course; score: number }[] = [];
  for (const c of courses) {
    if (!matchesFilters(c, f)) continue;
    const hay = `${c.name} ${c.name_original} ${c.professors.join(" ")} ${c.type} ${c.program}`.toLowerCase();
    let score = 0;
    for (const w of words) if (hay.includes(w)) score += c.name.toLowerCase().includes(w) ? 3 : 1;
    if (words.length && !score) continue;
    const s = statsOf(c.id);
    scored.push({ c, score: score + (s.quality ?? 3) * 0.1 });
  }
  scored.sort((a, b) => b.score - a.score);
  return { total: scored.length, hits: scored.slice(0, limit).map((x) => toHit(x.c)) };
}

/** Filters Tari can infer from a chat message (shown in the trace as the tool input). */
export function filtersFromMessage(text: string, profile: { program: string | null; year: number | null }): SearchFilters {
  const t = text.toLowerCase();
  const days: DayPrefs = parseDayPrefs(text);
  const f: SearchFilters = {};
  if (/\bge\b|general education|교양/.test(t)) f.program = "GE";
  else if (/ai\s*&?\s*big data|\bai\b/.test(t)) f.program = "AI & Big Data";
  const y = parseYear(text);
  if (y) f.year = y;
  const type = t.match(/\b(basic|core|advanced|focus)\b/);
  if (type) f.type = type[1];
  if (days.only.length) f.days = days.only;
  if (days.off.length) f.freeDays = days.off;
  if (/light (work)?load|easy|chill|not much work/.test(t)) f.maxWorkload = 3;
  if (/english only|in english/.test(t)) f.englishOnly = true;
  // Free-text part: only when the message names something specific (not filters only).
  const hasFilters = Object.keys(f).length > 0;
  if (!hasFilters) f.query = text;
  else if (!f.program && profile.program && /for me|my major/.test(t)) f.program = profile.program;
  return f;
}

export function describeFilters(f: SearchFilters) {
  const parts: string[] = [];
  if (f.program) parts.push(f.program === "GE" ? "GE" : f.program);
  if (f.year) parts.push(`year ${f.year}`);
  if (f.type) parts.push(f.type);
  if (f.days?.length) parts.push(f.days.join("/"));
  if (f.freeDays?.length) parts.push(`no ${f.freeDays.join("/")}`);
  if (f.maxWorkload != null) parts.push(`workload ≤ ${f.maxWorkload}`);
  if (f.englishOnly) parts.push("English");
  if (f.query) parts.push(`"${f.query.slice(0, 40)}${f.query.length > 40 ? "…" : ""}"`);
  return parts.join(", ") || "all";
}

// ---------- get_course_reviews ----------
export function courseReviews(courseId: string, extra: Review[] = []) {
  const c = getCourse(courseId);
  if (!c) return null;
  const reviews = [...extra.filter((r) => r.courseId === courseId && r.moderation !== "hidden"), ...getSeedReviews(courseId)];
  const n = reviews.length;
  const avg = (k: "rating" | "difficulty" | "workload") => (n ? reviews.reduce((s, r) => s + r[k], 0) / n : null);
  const tagCount = new Map<string, number>();
  for (const r of reviews) for (const t of r.tags) tagCount.set(t, (tagCount.get(t) ?? 0) + 1);
  return {
    course: c,
    reviews,
    stats: {
      count: n,
      quality: avg("rating"),
      difficulty: avg("difficulty"),
      workload: avg("workload"),
      wouldTakeAgain: n ? Math.round((100 * reviews.filter((r) => r.wouldRecommend).length) / n) : null,
      topTags: [...tagCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([t]) => t),
    },
  };
}

// ---------- check_timetable ----------
export interface SectionCheck {
  courseId: string;
  name: string;
  section: string;
  schedule: string;
  inPlan: boolean;
  clashes: string[];
  remark: string | null;
}

export function checkSections(courseIds: string[], mine: Scheduled[], year: number | null): SectionCheck[] {
  const out: SectionCheck[] = [];
  for (const id of courseIds) {
    const c = getCourse(id);
    if (!c) continue;
    for (const s of c.sections) {
      const inPlan = mine.some((m) => m.courseId === c.id && m.section === s.section);
      const cl = inPlan ? [] : clashesWith({ courseId: c.id, name: c.name, section: s.section, slots: s.slots }, mine);
      out.push({
        courseId: c.id,
        name: c.name,
        section: s.section,
        schedule: s.schedule_text || "TBA",
        inPlan,
        clashes: cl.map((x) => describeClash(x)),
        remark: remarkProblem(s, year),
      });
    }
  }
  return out;
}

// ---------- registration notes ----------
let notes: string | null = null;
export function registrationNotes() {
  if (notes == null) {
    try {
      notes = readFileSync(path.join(process.cwd(), "data", "registration_notes.md"), "utf8");
    } catch {
      notes = "";
    }
  }
  return notes;
}

/** Lines of the registration notes that mention the message's key terms. */
export function searchNotes(text: string) {
  const terms = (text.toLowerCase().match(/focus|basic|core|advanced|credit\w*|graduat\w*|regist\w*|deadline|special|period|limit|minor|track|double major/g) ?? []).map((t) =>
    t.replace(/s$/, ""),
  );
  if (!terms.length) return null;
  const lines = registrationNotes()
    .split("\n")
    .filter((l) => l.trim() && terms.some((t) => l.toLowerCase().includes(t)));
  return { terms: [...new Set(terms)], lines };
}
