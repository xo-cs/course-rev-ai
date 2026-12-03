"use client";

// Short mood reactions (worried, relieved, celebrating, proud...). Kept apart from tariMood.ts
// so chatStore can trigger them without an import cycle.
import type { TariMood } from "@/components/tari/Tari";
import { createMemoryStore } from "./memoryStore";

export const reactionStore = createMemoryStore<TariMood | null>(null);
let timer: ReturnType<typeof setTimeout> | null = null;

/** Show a mood for `ms`, then fall back to the default (thinking / welcome / idle). */
export function reactTari(mood: TariMood, ms = 3500) {
  if (timer) clearTimeout(timer);
  reactionStore.set(mood);
  timer = setTimeout(() => reactionStore.set(null), ms);
}

/** Several moods in a row, e.g. relieved → happy. */
export function reactTariSequence(seq: [TariMood, number][]) {
  let at = 0;
  for (const [mood, ms] of seq) {
    setTimeout(() => reactTari(mood, ms), at);
    at += ms;
  }
}
