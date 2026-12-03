"use client";

import { semesterIcsHref } from "@/lib/icsLink";
import { myCoursesStore } from "@/lib/myCoursesStore";

/** "One tap to your calendar": the whole semester as an .ics file (Google, Apple, Outlook). */
export function IcsButton() {
  const mine = myCoursesStore.useAll();
  if (!mine.length) return null;
  return (
    <a href={semesterIcsHref(mine)} download className="inline-flex h-11 items-center gap-2 rounded-full border border-black px-5 text-sm font-semibold hover:bg-neutral-100">
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
      </svg>
      Add to phone calendar (.ics)
    </a>
  );
}
