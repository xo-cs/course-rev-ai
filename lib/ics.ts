// Weekly class events + .ics export for a list of sections. Pure, no storage.
import { getCourse } from "./catalog";
import type { Day } from "./types";

export const TIMEZONE = "Asia/Seoul";
const DAY_INDEX: Record<Day, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
const RRULE_DAY: Record<Day, string> = { Sun: "SU", Mon: "MO", Tue: "TU", Wed: "WE", Thu: "TH", Fri: "FR", Sat: "SA" };

export interface ClassEvent {
  title: string;
  courseId: string;
  section: string;
  day: Day;
  /** First occurrence, local Seoul time, e.g. "2026-12-08T13:00:00". */
  start: string;
  end: string;
  timezone: string;
  /** e.g. "FREQ=WEEKLY;BYDAY=TU;COUNT=16" */
  rrule: string;
  location: string;
  description: string;
}

/** Next Monday on or after a date (YYYY-MM-DD in, YYYY-MM-DD out). */
export function nextMonday(from = new Date()) {
  const d = new Date(Date.UTC(from.getFullYear(), from.getMonth(), from.getDate()));
  const add = (8 - d.getUTCDay()) % 7;
  d.setUTCDate(d.getUTCDate() + add);
  return d.toISOString().slice(0, 10);
}

function dateOnWeekday(startDate: string, day: Day) {
  const d = new Date(`${startDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + ((DAY_INDEX[day] - d.getUTCDay() + 7) % 7));
  return d.toISOString().slice(0, 10);
}

/** One weekly event per meeting slot. Unknown sections and TBA schedules are reported back, not invented. */
export function classEvents(sections: { courseId: string; section: string }[], startDate: string, weeks: number) {
  const events: ClassEvent[] = [];
  const skipped: string[] = [];
  for (const { courseId, section } of sections) {
    const c = getCourse(courseId);
    const s = c?.sections.find((x) => x.section === section);
    if (!c || !s) {
      skipped.push(`${courseId} ${section}: not in the catalog`);
      continue;
    }
    if (!s.slots.length) {
      skipped.push(`${c.name} ${section}: schedule TBA`);
      continue;
    }
    for (const slot of s.slots) {
      const date = dateOnWeekday(startDate, slot.day);
      events.push({
        title: `${c.name} (${section})`,
        courseId,
        section,
        day: slot.day,
        start: `${date}T${slot.start}:00`,
        end: `${date}T${slot.end}:00`,
        timezone: TIMEZONE,
        rrule: `FREQ=WEEKLY;BYDAY=${RRULE_DAY[slot.day]};COUNT=${weeks}`,
        location: s.room ? `Woosong University ${s.room}` : "Woosong University",
        description: [`Prof. ${s.professor || "TBA"}`, `${c.credits ?? "?"} credits`, s.remark ? `Note: ${s.remark}` : "", "From the Spring 2025 timetable via CourseRevAI"]
          .filter(Boolean)
          .join(" · "),
      });
    }
  }
  return { events, skipped };
}

const esc = (v: string) => v.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
const stamp = (local: string) => local.replace(/[-:]/g, "").slice(0, 15);

/** RFC 5545 line folding at 75 octets. */
function fold(line: string) {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 75) return line;
  const out: string[] = [];
  let cur = "";
  for (const ch of line) {
    if (new TextEncoder().encode(cur + ch).length > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = ch;
    } else cur += ch;
  }
  out.push(cur);
  return out.join("\r\n ");
}

export function toIcs(events: ClassEvent[], name = "My semester (CourseRevAI)") {
  const now = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//CourseRevAI//Tari//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${esc(name)}`,
    `X-WR-TIMEZONE:${TIMEZONE}`,
    "BEGIN:VTIMEZONE",
    `TZID:${TIMEZONE}`,
    "BEGIN:STANDARD",
    "DTSTART:19700101T000000",
    "TZOFFSETFROM:+0900",
    "TZOFFSETTO:+0900",
    "TZNAME:KST",
    "END:STANDARD",
    "END:VTIMEZONE",
    ...events.flatMap((e, i) => [
      "BEGIN:VEVENT",
      `UID:${e.courseId}-${e.section}-${e.day}-${i}@courserevai`,
      `DTSTAMP:${now}`,
      `DTSTART;TZID=${TIMEZONE}:${stamp(e.start)}`,
      `DTEND;TZID=${TIMEZONE}:${stamp(e.end)}`,
      `RRULE:${e.rrule}`,
      `SUMMARY:${esc(e.title)}`,
      `LOCATION:${esc(e.location)}`,
      `DESCRIPTION:${esc(e.description)}`,
      "END:VEVENT",
    ]),
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}
