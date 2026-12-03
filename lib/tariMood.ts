"use client";

// Tari's mood, shared by every Tari on screen (chat header, bubbles, empty state).
// Priority: a short "reaction" (set by the agent: worried, relieved, celebrating, proud...)
// > thinking while a reply is pending > the welcome-back mood > idle.
import { useEffect } from "react";
import type { TariMood } from "@/components/tari/Tari";
import { chatStore } from "./chatStore";
import { createMemoryStore } from "./memoryStore";

const reaction = createMemoryStore<{ mood: TariMood; until: number } | null>(null);
let timer: ReturnType<typeof setTimeout> | null = null;

/** Show a mood for `ms` (then fall back to the default). */
export function reactTari(mood: TariMood, ms = 3500) {
  if (timer) clearTimeout(timer);
  reaction.set({ mood, until: Date.now() + ms });
  timer = setTimeout(() => reaction.set(null), ms);
}

// ---------- welcome back ----------
export interface Welcome {
  days: number;
  mood: TariMood;
  line: string;
}
const LAST_VISIT = "crai.lastVisit.v1";
const welcome = createMemoryStore<Welcome | null>(null);
let welcomeChecked = false;

/** Reads the last visit once per page load, then stamps this visit. ?away=N (days) fakes it for the demo. */
export function checkWelcomeBack() {
  if (welcomeChecked || typeof window === "undefined") return;
  welcomeChecked = true;
  let days = 0;
  try {
    const fake = new URLSearchParams(window.location.search).get("away");
    const last = Number(localStorage.getItem(LAST_VISIT) || 0);
    if (fake && /^\d+$/.test(fake)) days = Number(fake);
    else if (last) days = Math.floor((Date.now() - last) / 86_400_000);
    localStorage.setItem(LAST_VISIT, String(Date.now()));
  } catch {
    /* storage blocked */
  }
  if (days >= 7)
    welcome.set({ days, mood: "sad", line: `It's been ${days} days. I missed you a little! No worries, let's pick up where we left off.` });
  else if (days >= 3) welcome.set({ days, mood: "sleepy", line: `*yawn* ${days} days already? Welcome back! I'm awake now, what are we planning?` });
}

/** Dismissed when the student sends something. */
export const clearWelcome = () => welcome.get() && welcome.set(null);
export const useWelcome = () => welcome.useValue();

export function useTariMood(): TariMood {
  const r = reaction.useValue();
  const pending = chatStore.usePending();
  const w = welcome.useValue();
  useEffect(() => {
    checkWelcomeBack();
  }, []);
  if (r) return r.mood; // cleared by its timer
  if (pending) return "thinking";
  if (w) return w.mood;
  return "idle";
}
