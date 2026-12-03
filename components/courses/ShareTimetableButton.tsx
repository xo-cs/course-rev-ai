"use client";

import { useState } from "react";
import { encodeShareCode } from "@/lib/groupSchedule";
import { myCoursesStore } from "@/lib/myCoursesStore";
import { profileStore } from "@/lib/profileStore";
import { showToast } from "@/lib/toast";

/** Copies a share code of My Courses for teammates ("Find a meeting time for my team"). Nothing is uploaded. */
export function ShareTimetableButton() {
  const mine = myCoursesStore.useAll();
  const [code, setCode] = useState<string | null>(null);
  if (!mine.length) return null;
  async function share() {
    const c = encodeShareCode({
      name: profileStore.get().name || "Teammate",
      classes: mine.map((m) => ({ courseId: m.courseId, name: m.name, section: m.section, slots: m.slots })),
    });
    setCode(c);
    try {
      await navigator.clipboard.writeText(c);
      showToast("Share code copied. Teammates paste it in Tari: “Find a meeting time for my team”.");
    } catch {
      /* clipboard blocked: the code is shown below to copy by hand */
    }
  }
  return (
    <div className="flex flex-col items-start gap-1">
      <button type="button" onClick={share} className="inline-flex h-11 items-center rounded-full border border-neutral-300 px-5 text-sm font-semibold hover:border-black">
        Share my timetable
      </button>
      {code && (
        <input readOnly value={code} onFocus={(e) => e.currentTarget.select()} aria-label="Your timetable share code" className="h-9 w-56 rounded-full border border-neutral-300 px-3 font-mono text-[11px]" />
      )}
    </div>
  );
}
