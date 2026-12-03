// Validators for anything Tari proposes (Add buttons, plans). Run in code, never by the model.
// Shared by /api/chat (self-correction loop), /api/plan and the MCP server.
import { getCourse } from "./catalog";
import { clashesWith, describeClash, type Scheduled } from "./schedule";
import type { Day, Section } from "./types";

export const MAX_CREDITS = 21;

export interface Proposal {
  courseId: string;
  section: string;
}

export interface DayPrefs {
  /** Days the student wants free ("no Friday", "free Friday", "Friday off"). */
  off: Day[];
  /** Days the student asked for ("on Monday or Wednesday"). Empty = any. */
  only: Day[];
}

export interface ValidationContext {
  year: number | null;
  myCourses: (Scheduled & { credits: number | null })[];
  days: DayPrefs;
  maxCredits?: number;
}

export type CheckName = "catalog" | "clash" | "remark" | "credits" | "days" | "duplicate";
export interface Failure {
  proposal: Proposal;
  check: CheckName;
  /** Short, human: "clash with SW Engineering (001) on Tue 13:00–16:00". */
  message: string;
}
export interface ValidationResult {
  ok: boolean;
  checked: number;
  failures: Failure[];
  /** Checks that ran (for the trace line). */
  checks: CheckName[];
}

const DAY_WORDS: [Day, RegExp][] = [
  ["Mon", /mon(day)?s?|월요일|понедельник/],
  ["Tue", /tue(s|sday)?s?|화요일|вторник/],
  ["Wed", /wed(nesday)?s?|수요일|сред[аеуы]/],
  ["Thu", /thu(rs|rsday)?s?|목요일|четверг/],
  ["Fri", /fri(day)?s?|금요일|пятниц[аеуы]/],
  ["Sat", /sat(urday)?s?|토요일|суббот[аеуы]/],
];

/** Day preferences from the student's message. Conservative: only clear phrasings count. */
export function parseDayPrefs(text: string): DayPrefs {
  const t = text.toLowerCase();
  const off: Day[] = [];
  const only: Day[] = [];
  for (const [day, re] of DAY_WORDS) {
    const w = re.source;
    // "a course for my free Friday" = fill that day, not keep it free.
    if (new RegExp(`(for|on|fill)\\s+my\\s+(free|empty)\\s+(${w})\\b`).test(t)) {
      only.push(day);
      continue;
    }
    if (new RegExp(`(free|no|without|keep|empty)\\s+(classes\\s+on\\s+)?(${w})\\b|(${w})\\s+(off|free)\\b|(${w})\\s*(공강|쉬)|свободн\\w*\\s+(${w})`).test(t)) off.push(day);
  }
  // "on Monday or Wednesday"
  for (const m of t.matchAll(/\bon\s+([a-z]+(?:\s*(?:,|or|and|\/)\s*[a-z]+)*)/g)) {
    for (const [day, re] of DAY_WORDS) if (new RegExp(`\\b(${re.source})\\b`).test(m[1]) && !off.includes(day)) only.push(day);
  }
  return { off, only: [...new Set(only)] };
}

/** Year from the message ("3rd year", "year 2", "3학년", "3 курс"), else null. */
export function parseYear(text: string): number | null {
  const m = text.toLowerCase().match(/\b([1-4])(?:st|nd|rd|th)?[\s-]*year\b|\byear\s*([1-4])\b|([1-4])\s*학년|([1-4])\s*курс/);
  const n = m && Number(m[1] ?? m[2] ?? m[3] ?? m[4]);
  if (n) return n;
  const words: Record<string, number> = { first: 1, second: 2, third: 3, fourth: 4, freshman: 1, sophomore: 2, junior: 3, senior: 4 };
  const w = text.toLowerCase().match(/\b(first|second|third|fourth)\s+year\b|\b(freshman|sophomore|junior|senior)\b(?!\s+only)/);
  return w ? words[w[1] ?? w[2]] : null;
}

/** Why a section's remark rules this student out, or null if it doesn't. */
export function remarkProblem(s: Pick<Section, "remark">, year: number | null): string | null {
  const r = s.remark.toLowerCase();
  if (!r) return null;
  if (/freshman/.test(r) && year != null && year !== 1) return `"${s.remark}" (you're year ${year})`;
  if (/korean (only|section|student)/.test(r)) return `"${s.remark}" (Korean-taught section for Korean students)`;
  if (/sica only|only the students who registered/.test(r)) return `"${s.remark}"`;
  return null;
}

const human = (d: Day) => ({ Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday", Sat: "Saturday", Sun: "Sunday" })[d];

/**
 * Checks proposals against the catalog, My Courses, each other, remarks, credit limit and day preferences.
 * Proposals of a course already in My Courses with another section count as a switch (not a clash, no extra credits).
 */
export function validateProposals(proposals: Proposal[], ctx: ValidationContext): ValidationResult {
  const max = ctx.maxCredits ?? MAX_CREDITS;
  const failures: Failure[] = [];
  const accepted: (Scheduled & { credits: number | null })[] = [];
  const checks: CheckName[] = ["catalog", "clash", "remark", "credits"];
  if (ctx.days.off.length || ctx.days.only.length) checks.push("days");

  for (const p of proposals) {
    const c = getCourse(p.courseId);
    const s = c?.sections.find((x) => x.section === p.section);
    if (!c || !s) {
      failures.push({ proposal: p, check: "catalog", message: `${p.courseId} section ${p.section} is not in the catalog` });
      continue;
    }
    const label = `${c.name} ${s.section}`;
    if (ctx.myCourses.some((m) => m.courseId === c.id && m.section === s.section)) {
      failures.push({ proposal: p, check: "duplicate", message: `${label} is already in My Courses` });
      continue;
    }
    const me: Scheduled = { courseId: c.id, name: c.name, section: s.section, slots: s.slots };
    // Other proposals of the same course are alternatives, not a plan: only check against different courses.
    const clash = clashesWith(me, [...ctx.myCourses, ...accepted]);
    if (clash.length) {
      failures.push({ proposal: p, check: "clash", message: `${label}: clash with ${describeClash(clash[0])}` });
      continue;
    }
    const rp = remarkProblem(s, ctx.year);
    if (rp) {
      failures.push({ proposal: p, check: "remark", message: `${label}: remark ${rp}` });
      continue;
    }
    const offHit = s.slots.find((x) => ctx.days.off.includes(x.day));
    if (offHit) {
      failures.push({ proposal: p, check: "days", message: `${label} meets on ${human(offHit.day)}, which you wanted free` });
      continue;
    }
    const outside = ctx.days.only.length ? s.slots.find((x) => !ctx.days.only.includes(x.day)) : undefined;
    if (outside) {
      failures.push({ proposal: p, check: "days", message: `${label} meets on ${human(outside.day)}, not on ${ctx.days.only.map(human).join(" or ")}` });
      continue;
    }
    accepted.push({ ...me, credits: c.credits });
  }

  // Credit limit: My Courses + one section per newly proposed course.
  const planned = new Set(ctx.myCourses.map((m) => m.courseId));
  const current = ctx.myCourses.reduce((n, m) => n + (m.credits ?? 0), 0);
  const added = [...new Map(accepted.filter((a) => !planned.has(a.courseId)).map((a) => [a.courseId, a.credits ?? 0])).values()].reduce((n, x) => n + x, 0);
  if (accepted.length && current + added > max) {
    const last = accepted[accepted.length - 1];
    failures.push({
      proposal: { courseId: last.courseId, section: last.section },
      check: "credits",
      message: `adding these makes ${current + added} credits (limit ${max})`,
    });
  }
  return { ok: failures.length === 0, checked: proposals.length, failures, checks };
}

/** Sections of the same course that would pass every check (for the retry hint). */
export function passingAlternatives(courseId: string, ctx: ValidationContext, exclude: Proposal[] = []) {
  const c = getCourse(courseId);
  if (!c) return [];
  return c.sections
    .filter((s) => !exclude.some((e) => e.courseId === courseId && e.section === s.section))
    .filter((s) => validateProposals([{ courseId, section: s.section }], ctx).ok)
    .map((s) => ({ courseId, section: s.section, scheduleText: s.schedule_text || "Schedule TBA" }));
}
