// "Find a meeting time for my team": common free slots across timetables, computed in code.
// Share codes carry the timetable itself (no server storage). Pure functions, client-safe.
import { toMinutes } from "./schedule";
import type { Day, Slot } from "./types";

export interface Teammate {
  name: string;
  sample?: boolean;
  classes: { courseId: string; name: string; section: string; slots: Slot[]; room?: string }[];
}

export interface FreeSlot {
  day: Day;
  start: string;
  end: string;
  minutes: number;
  /** Why this slot works (filled by slotReasons). */
  reasons?: string[];
}

const DAYS: Day[] = ["Mon", "Tue", "Wed", "Thu", "Fri"];
const DAY_START = 9 * 60;
const DAY_END = 20 * 60;
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** Sample teammates (fictional) with real sections from the Spring 2025 timetable. */
export const SAMPLE_TEAMMATES: Teammate[] = [
  {
    name: "Mina (sample)",
    sample: true,
    classes: [
      { courseId: "ai-computer-vision", name: "Computer Vision", section: "002", room: "S2 401", slots: [{ day: "Wed", start: "16:00", end: "19:00" }] },
      { courseId: "ai-algorithm", name: "Algorithm", section: "001", room: "S2 402", slots: [{ day: "Mon", start: "13:00", end: "16:00" }] },
      { courseId: "ai-understanding-llm", name: "Understanding LLM", section: "002", room: "W19 101", slots: [{ day: "Thu", start: "09:00", end: "12:00" }] },
    ],
  },
  {
    name: "Daniyar (sample)",
    sample: true,
    classes: [
      { courseId: "ai-operating-system", name: "Operating System", section: "003", room: "S2 103", slots: [{ day: "Thu", start: "13:00", end: "16:00" }] },
      { courseId: "ai-c-programming-language", name: "C Programming Language", section: "001", room: "S2 302", slots: [{ day: "Mon", start: "09:00", end: "12:00" }] },
      { courseId: "ge-creative-problem-solving", name: "Creative Problem Solving", section: "001", room: "W19 104", slots: [{ day: "Mon", start: "16:00", end: "18:00" }] },
    ],
  },
  {
    name: "Sofia (sample)",
    sample: true,
    classes: [
      { courseId: "ai-cloud-platform", name: "Cloud platform", section: "002", room: "W19 101", slots: [{ day: "Thu", start: "13:00", end: "16:00" }] },
      {
        courseId: "ge-basic-korean-1",
        room: "W6 408",
        name: "Basic Korean 1",
        section: "001",
        slots: [
          { day: "Mon", start: "15:00", end: "16:30" },
          { day: "Tue", start: "15:00", end: "16:30" },
        ],
      },
      { courseId: "ai-sw-engineering", name: "SW engineering", section: "002", room: "S2 401", slots: [{ day: "Wed", start: "13:00", end: "16:00" }] },
    ],
  },
];

// ---------- share codes ----------
// TARI1.<base64url of {n, c:[[courseId, name, section, "Tue 13:00-16:00;Thu ..."]]}>
const b64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64 = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)));

export function encodeShareCode(t: Teammate) {
  const c = t.classes.map((x) => [x.courseId, x.name, x.section, x.slots.map((s) => `${s.day} ${s.start}-${s.end}`).join(";"), x.room ?? ""]);
  return `TARI1.${b64(JSON.stringify({ n: t.name, c }))}`;
}

export function decodeShareCode(code: string): Teammate | null {
  const m = code.trim().match(/^TARI1\.([A-Za-z0-9_-]+)$/);
  if (!m) return null;
  try {
    const d = JSON.parse(unb64(m[1])) as { n?: unknown; c?: unknown };
    if (typeof d.n !== "string" || !Array.isArray(d.c)) return null;
    const classes = d.c.slice(0, 15).map((row) => {
      const [courseId, name, section, when, room] = (row as unknown[]).map((v) => String(v ?? ""));
      const slots = when
        .split(";")
        .map((w) => w.match(/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun) (\d{2}:\d{2})-(\d{2}:\d{2})$/))
        .filter((x): x is RegExpMatchArray => Boolean(x))
        .map((x) => ({ day: x[1] as Day, start: x[2], end: x[3] }));
      return { courseId: courseId.slice(0, 200), name: name.slice(0, 120), section: section.slice(0, 10), slots, room: room.slice(0, 20) || undefined };
    });
    return { name: d.n.slice(0, 40) || "Teammate", classes };
  } catch {
    return null;
  }
}

// ---------- common free slots ----------
/** Free windows (Mon-Fri, 09:00-20:00) when nobody has class, at least `minMinutes` long, longest first per day. */
export function commonFreeSlots(people: Teammate[], minMinutes = 60): FreeSlot[] {
  const out: FreeSlot[] = [];
  for (const day of DAYS) {
    const busy = people
      .flatMap((p) => p.classes.flatMap((c) => c.slots))
      .filter((s) => s.day === day)
      .map((s) => [Math.max(DAY_START, toMinutes(s.start)), Math.min(DAY_END, toMinutes(s.end))] as const)
      .filter(([a, b]) => a < b)
      .sort((x, y) => x[0] - y[0]);
    let cursor = DAY_START;
    for (const [a, b] of busy) {
      if (a - cursor >= minMinutes) out.push({ day, start: hhmm(cursor), end: hhmm(a), minutes: a - cursor });
      cursor = Math.max(cursor, b);
    }
    if (DAY_END - cursor >= minMinutes) out.push({ day, start: hhmm(cursor), end: hhmm(DAY_END), minutes: DAY_END - cursor });
  }
  return out;
}

/** Best options first: weekday afternoons (11:00-18:00) of 1.5h+ rank higher; then longer windows. */
export function rankSlots(slots: FreeSlot[]) {
  const score = (s: FreeSlot) => {
    const mid = (toMinutes(s.start) + toMinutes(s.end)) / 2;
    return (mid >= 11 * 60 && mid <= 18 * 60 ? 2 : 0) + Math.min(s.minutes, 180) / 90;
  };
  return [...slots].sort((a, b) => score(b) - score(a));
}

// ---------- why a slot works ----------
const building = (room?: string) => room?.trim().split(/\s+/)[0] || "";
const first = (name: string) => name.replace(/\s*\(sample\)$/, "").split(" ")[0];

/**
 * Plain reasons for a slot, computed from the timetables (never invented):
 * everyone free, who is already on campus right before (and in which building), what comes right after.
 */
export function slotReasons(slot: FreeSlot, people: Teammate[]): string[] {
  const start = toMinutes(slot.start);
  const end = toMinutes(slot.end);
  const reasons = [`Everyone is free (${people.length} ${people.length === 1 ? "person" : "people"}).`];
  const onDay = (p: Teammate) => p.classes.flatMap((c) => c.slots.filter((s) => s.day === slot.day).map((s) => ({ ...s, course: c.name, room: c.room })));
  const before = people
    .map((p) => ({ p, c: onDay(p).find((s) => toMinutes(s.end) <= start && start - toMinutes(s.end) <= 30) }))
    .filter((x): x is { p: Teammate; c: NonNullable<typeof x.c> } => Boolean(x.c));
  const byBuilding = new Map<string, string[]>();
  for (const { p, c } of before) if (building(c.room)) byBuilding.set(building(c.room), [...(byBuilding.get(building(c.room)) ?? []), first(p.name)]);
  const [topBuilding, names] = [...byBuilding.entries()].sort((a, b) => b[1].length - a[1].length)[0] ?? [];
  if (topBuilding && names && names.length > 1) reasons.push(`Right after class for ${names.join(" and ")}, who are already in building ${topBuilding}.`);
  else if (before[0]) reasons.push(`Right after ${first(before[0].p.name)}'s ${before[0].c.course} class${building(before[0].c.room) ? ` in building ${building(before[0].c.room)}` : ""}.`);
  const after = people
    .map((p) => ({ p, c: onDay(p).find((s) => toMinutes(s.start) >= end && toMinutes(s.start) - end <= 30) }))
    .filter((x) => x.c)
    .map((x) => first(x.p.name));
  if (after.length) reasons.push(`Ends before ${after.join(" and ")} ${after.length > 1 ? "have" : "has"} class at ${slot.end}.`);
  const onCampus = people.filter((p) => onDay(p).length).length;
  if (onCampus === people.length) reasons.push(`Everyone already has class on ${slot.day}, so nobody comes in just for this.`);
  else if (onCampus === 0) reasons.push(`Nobody has class on ${slot.day}: good for an online call.`);
  if (slot.minutes >= 120) reasons.push(`${Math.floor(slot.minutes / 60)}h window, room to run over.`);
  return reasons;
}

/** Ranked slots with reasons; slots right after someone's class (people already on campus) rank a bit higher. */
export function suggestSlots(people: Teammate[], opts: { exclude?: { day: Day; start: string }[]; limit?: number } = {}) {
  const free = commonFreeSlots(people, 60).filter((s) => !opts.exclude?.some((x) => x.day === s.day && x.start === s.start));
  return rankSlots(free)
    .map((s) => ({ ...s, reasons: slotReasons(s, people) }))
    .sort((a, b) => (b.reasons.length >= 3 ? 1 : 0) - (a.reasons.length >= 3 ? 1 : 0))
    .slice(0, opts.limit ?? 5);
}

// ---------- invite (.ics, one meeting) ----------
const DAY_INDEX: Record<Day, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

export function nextDateFor(day: Day, from = new Date()) {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  d.setDate(d.getDate() + (((DAY_INDEX[day] - d.getDay() + 7) % 7) || 7));
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
}

/** A 60-minute team meeting at the start of the free window, next week's occurrence (Asia/Seoul). */
export function meetingIcs(slot: FreeSlot, people: string[], minutes = 60) {
  const date = nextDateFor(slot.day);
  const start = toMinutes(slot.start);
  const end = Math.min(start + minutes, toMinutes(slot.end));
  const t = (m: number) => hhmm(m).replace(":", "") + "00";
  const esc = (v: string) => v.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,");
  const now = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//CourseRevAI//Tari team meeting//EN",
    "METHOD:PUBLISH",
    "BEGIN:VTIMEZONE",
    "TZID:Asia/Seoul",
    "BEGIN:STANDARD",
    "DTSTART:19700101T000000",
    "TZOFFSETFROM:+0900",
    "TZOFFSETTO:+0900",
    "TZNAME:KST",
    "END:STANDARD",
    "END:VTIMEZONE",
    "BEGIN:VEVENT",
    `UID:team-${date}-${t(start)}@courserevai`,
    `DTSTAMP:${now}`,
    `DTSTART;TZID=Asia/Seoul:${date}T${t(start)}`,
    `DTEND;TZID=Asia/Seoul:${date}T${t(end)}`,
    "SUMMARY:Group project meeting",
    `DESCRIPTION:${esc(`Everyone is free (found by Tari, CourseRevAI): ${people.join(", ")}`)}`,
    "LOCATION:Woosong University",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}
