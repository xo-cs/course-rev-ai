"use client";

import { useState } from "react";
import { TARI_MOODS, type TariMood } from "@/components/tari/moods";
import { Tari } from "@/components/tari/Tari";

/** One big Tari that switches moods, to show the transitions (presentation). */
export function MoodPlayground() {
  const [mood, setMood] = useState<TariMood>("idle");
  return (
    <section className="mt-12 rounded-3xl border border-black p-6">
      <h2 className="text-2xl font-semibold">Transitions</h2>
      <p className="mt-1 text-neutral-600">Pick a mood and watch Tari move into it.</p>
      <div className="mt-6 flex flex-col items-center gap-6 md:flex-row">
        <Tari mood={mood} size={260} title={`Tari, ${mood}`} />
        <div className="flex flex-wrap gap-2">
          {TARI_MOODS.map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mood === m}
              onClick={() => setMood(m)}
              className={`h-11 rounded-full border px-4 font-medium capitalize ${mood === m ? "border-black bg-black text-white" : "border-neutral-300 hover:border-black"}`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
