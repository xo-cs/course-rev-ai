"use client";

import { useState } from "react";
import { chatStore, type ChatMessage } from "@/lib/chatStore";
import { commonFreeSlots, decodeShareCode, meetingIcs, rankSlots, SAMPLE_TEAMMATES, type FreeSlot, type Teammate } from "@/lib/groupSchedule";
import { myCoursesStore } from "@/lib/myCoursesStore";
import { profileStore } from "@/lib/profileStore";
import { reactTari } from "@/lib/tariReaction";
import type { TraceStep } from "@/lib/trace";

const DAY_NAME = { Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday", Sat: "Saturday", Sun: "Sunday" } as const;

/** Picker inside Tari's bubble: you + sample teammates + pasted share codes. */
export function TeamFinder({ message }: { message: ChatMessage }) {
  const done = Boolean(message.teamFinder?.done);
  const [picked, setPicked] = useState<Record<string, boolean>>(() => Object.fromEntries(SAMPLE_TEAMMATES.map((t) => [t.name, true])));
  const [extra, setExtra] = useState<Teammate[]>([]);
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState("");
  const mine = myCoursesStore.useAll();

  function addCode() {
    const t = decodeShareCode(code);
    if (!t) return setCodeError("That doesn't look like a Tari share code (it starts with TARI1.).");
    setExtra((x) => [...x.filter((y) => y.name !== t.name), t]);
    setPicked((p) => ({ ...p, [t.name]: true }));
    setCode("");
    setCodeError("");
  }

  function find() {
    const me: Teammate = { name: profileStore.get().name || "You", classes: mine.map((m) => ({ courseId: m.courseId, name: m.name, section: m.section, slots: m.slots })) };
    const team = [me, ...[...SAMPLE_TEAMMATES, ...extra].filter((t) => picked[t.name])];
    // Real steps, timed, shown as the agent trace.
    const trace: TraceStep[] = [];
    let t0 = performance.now();
    const classes = team.reduce((n, p) => n + p.classes.length, 0);
    trace.push({ id: "t1", tool: "read_timetables", input: team.map((p) => p.name).join(", "), status: "ok", result: `${team.length} people · ${classes} classes`, ms: performance.now() - t0 });
    t0 = performance.now();
    const free = commonFreeSlots(team, 60);
    trace.push({ id: "t2", tool: "find_common_free_slots", input: "Mon–Fri 09:00–20:00 · ≥ 60 min", status: free.length ? "ok" : "fail", result: `${free.length} window${free.length === 1 ? "" : "s"} where nobody has class`, ms: performance.now() - t0 });
    t0 = performance.now();
    const top = rankSlots(free).slice(0, 5);
    trace.push({ id: "t3", tool: "rank_slots", input: "prefer 11:00–18:00, longer first", status: "ok", result: top.length ? `top ${top.length}` : "nothing to rank", ms: performance.now() - t0 });

    chatStore.updateMessage(message.id, { teamFinder: { done: true } });
    const people = team.map((p) => p.name);
    if (top.length) {
      reactTari("happy", 3000);
      chatStore.say(`Everyone (${people.join(", ")}) is free at these times. Download an invite and send it to your team:`, { trace, meeting: { slots: top, people } });
    } else {
      reactTari("worried", 3000);
      chatStore.say("I couldn't find a 60-minute window on weekdays when everyone is free. Try leaving someone out, or meet online in the evening.", { trace, error: true });
    }
  }

  const all = [...SAMPLE_TEAMMATES, ...extra];
  return (
    <div className="mt-2 space-y-2 rounded-2xl border border-neutral-300 bg-white p-3 text-[13px]">
      <p className="font-semibold">Team</p>
      <p className="text-neutral-600">
        You: {mine.length ? `${mine.length} class${mine.length === 1 ? "" : "es"} from My Courses` : "no classes in My Courses yet"}
      </p>
      <ul className="space-y-1">
        {all.map((t) => (
          <li key={t.name}>
            <label className="flex min-h-9 items-center gap-2">
              <input
                type="checkbox"
                className="size-4 accent-black"
                disabled={done}
                checked={Boolean(picked[t.name])}
                onChange={(e) => setPicked((p) => ({ ...p, [t.name]: e.target.checked }))}
              />
              <span className="font-medium">{t.name}</span>
              <span className="truncate text-neutral-500">{t.classes.length} classes</span>
            </label>
          </li>
        ))}
      </ul>
      {!done && (
        <>
          <div className="flex gap-1.5">
            <input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Paste a teammate's share code"
              aria-label="Teammate share code"
              className="h-10 min-w-0 flex-1 rounded-full border border-neutral-300 px-3 font-mono text-[12px] outline-none focus:border-black"
            />
            <button type="button" onClick={addCode} disabled={!code.trim()} className="h-10 shrink-0 rounded-full border border-black px-3 font-semibold disabled:border-neutral-300 disabled:text-neutral-400">
              Add
            </button>
          </div>
          {codeError && <p role="alert" className="font-medium">{codeError}</p>}
          <button type="button" onClick={find} className="h-10 w-full rounded-full bg-black font-semibold text-white hover:bg-neutral-800">
            Find common free time
          </button>
        </>
      )}
    </div>
  );
}

function download(slot: FreeSlot, people: string[]) {
  const blob = new Blob([meetingIcs(slot, people)], { type: "text/calendar" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `team-meeting-${slot.day.toLowerCase()}-${slot.start.replace(":", "")}.ics`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Common free slots with a downloadable .ics invite each. */
export function MeetingSlots({ slots, people }: { slots: FreeSlot[]; people: string[] }) {
  return (
    <ul className="mt-2 space-y-1.5">
      {slots.map((s) => (
        <li key={`${s.day}${s.start}`} className="flex items-center gap-2 rounded-2xl border border-neutral-300 bg-white p-2.5 text-[13px]">
          <div className="min-w-0 flex-1">
            <p className="font-semibold">
              {DAY_NAME[s.day]} {s.start}–{s.end}
            </p>
            <p className="text-neutral-600">{Math.floor(s.minutes / 60)}h{s.minutes % 60 ? ` ${s.minutes % 60}m` : ""} free for everyone</p>
          </div>
          <button type="button" onClick={() => download(s, people)} className="h-10 shrink-0 rounded-full bg-black px-3 font-semibold text-white hover:bg-neutral-800">
            Invite (.ics)
          </button>
        </li>
      ))}
    </ul>
  );
}
