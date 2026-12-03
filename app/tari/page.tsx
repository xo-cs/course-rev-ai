import type { Metadata } from "next";
import Link from "next/link";
import { TARI_MOODS } from "@/components/tari/moods";
import { Tari } from "@/components/tari/Tari";
import { MoodPlayground } from "./MoodPlayground";

export const metadata: Metadata = {
  title: "Tari moods · CourseRevAI",
  robots: { index: false, follow: false },
};

const NOTES: Record<(typeof TARI_MOODS)[number], string> = {
  idle: "Default. Blinks now and then.",
  thinking: "Clock hands spin while tools run.",
  happy: "Answer delivered.",
  worried: "A validator failed (clash, remark, credits).",
  relieved: "The retry fixed it.",
  celebrating: "Plan accepted with zero clashes.",
  proud: "You earned points for a useful review.",
  sleepy: "Welcome back after 3+ days.",
  sad: "Welcome back after 7+ days (gentle, no guilt).",
};

/** Hidden page: every mood side by side (for checking and for the presentation). */
export default function TariPage() {
  return (
    <main className="mx-auto min-h-dvh max-w-6xl px-6 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-neutral-500">Time + Review =</p>
          <h1 className="text-5xl font-bold tracking-tight">Tari</h1>
          <p className="mt-2 max-w-xl text-neutral-600">
            The AI course buddy inside CourseRevAI. Its face is a clock: the hands spin while it thinks. Tari character designed by our team.
          </p>
        </div>
        <Link href="/reviews" className="h-11 rounded-full border border-black px-5 font-semibold leading-[2.6rem] hover:bg-neutral-100">
          Back to the app
        </Link>
      </div>

      <ul className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {TARI_MOODS.map((m) => (
          <li key={m} className="flex flex-col items-center rounded-3xl border border-neutral-200 px-3 pb-5 pt-6 text-center">
            <Tari mood={m} size={150} title={`Tari, ${m}`} />
            <p className="mt-3 text-lg font-semibold capitalize">{m}</p>
            <p className="mt-1 text-sm text-neutral-600">{NOTES[m]}</p>
          </li>
        ))}
      </ul>

      <section className="mt-12">
        <h2 className="text-2xl font-semibold">Avatar sizes</h2>
        <div className="mt-4 flex flex-wrap items-end gap-6">
          {[24, 28, 40, 64].map((s) => (
            <div key={s} className="flex flex-col items-center gap-1">
              <Tari crop="face" size={s} />
              <span className="text-xs text-neutral-500">{s}px</span>
            </div>
          ))}
        </div>
      </section>

      <MoodPlayground />
    </main>
  );
}
