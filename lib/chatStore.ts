"use client";

// Tari chat state. History is persisted in localStorage; the reply being streamed lives in memory.
// Both the desktop panel and the phone sheet render from these stores, so they stay in sync.
import { createLocalStore } from "./localStore";
import { createMemoryStore } from "./memoryStore";
import { myCoursesStore } from "./myCoursesStore";
import { profileStore } from "./profileStore";
import { reviewsStore } from "./reviewsStore";
import type { CreditCategory } from "./credits";
import { ImageCheckError, prepareScreenshot } from "./imageUtils";
import type { Plan, PlanPrefs } from "./planner";
import type { ChatEvent, RefCourse, RefSection } from "./tokens";
import type { TraceStep } from "./trace";
import type { FreeSlot, Teammate } from "./groupSchedule";
import { reactTari, reactTariSequence } from "./tariReaction";
import { getTariName } from "./tariName";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  at: number;
  refs?: Record<string, RefCourse>;
  secs?: Record<string, RefSection>;
  via?: string;
  error?: boolean;
  /** Thumbnail (data URL) of an uploaded screenshot, shown in the student's bubble. */
  image?: string;
  /** Extracted credits table, edited and confirmed in the bubble. */
  credits?: { categories: CreditCategory[]; status: "draft" | "saved" | "discarded" };
  /** "Plan my semester": preference picker, then plan cards. */
  planPicker?: Partial<PlanPrefs> & { done?: boolean };
  plans?: Plan[];
  /** Agent steps that produced this reply (collapsible trace above the answer). */
  trace?: TraceStep[];
  /** "Find a meeting time for my team": teammate picker, then common free slots. */
  teamFinder?: { done?: boolean };
  meeting?: { slots: FreeSlot[]; people: string[]; team?: Teammate[] };
  /** "One tap to your calendar": .ics download for what was just added. */
  ics?: { href: string; label: string };
}

/** "Find a meeting time for my team", "when can my group meet", "팀플 시간", "время для встречи". */
export const isTeamMeetingRequest = (t: string) =>
  /meeting time|time to meet|when can (my|our) (team|group)|team ?meeting|group (project|meeting)|meet with my (team|group)|팀플|팀 회의|모임 시간|встреч[аиу]|время для команды/i.test(t);

/** Parses "Plan my semester, 15 credits, no Friday, balanced". */
export function parsePlanRequest(text: string): Partial<PlanPrefs> | null {
  if (!/plan (my|the|a)?\s*semester/i.test(text)) return null;
  const out: Partial<PlanPrefs> = {};
  const cr = text.match(/\b(12|15|18|21)\b/);
  if (cr) out.credits = Number(cr[1]);
  if (/no (mon|monday)|monday off|mon(day)? free/i.test(text)) out.dayOff = "Mon";
  else if (/no (fri|friday)|friday off|fri(day)? free/i.test(text)) out.dayOff = "Fri";
  else if (/no day off|any day|every day/i.test(text)) out.dayOff = "none";
  const st = text.match(/\b(light|balanced|challenging)\b/i);
  if (st) out.style = st[1].toLowerCase() as PlanPrefs["style"];
  return out;
}

export interface PendingReply {
  text: string;
  refs: Record<string, RefCourse>;
  secs: Record<string, RefSection>;
  via?: string;
  trace?: TraceStep[];
}

/** Insert or update a step by id. */
function upsertStep(trace: TraceStep[] = [], s: TraceStep) {
  const i = trace.findIndex((x) => x.id === s.id);
  return i < 0 ? [...trace, s] : trace.map((x, j) => (j === i ? s : x));
}

export type ChatPage = "reviews" | "course" | "courses" | "calendar" | "other";

const history = createLocalStore<ChatMessage[]>("crai.chat.v1", []);
const pending = createMemoryStore<PendingReply | null>(null);
let controller: AbortController | null = null;

const uid = () => `m_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const MAX_STORED = 80;

export const chatStore = {
  useMessages: () => history.useValue(),
  usePending: () => pending.useValue(),

  /** Add a message without calling the chat API (local Tari replies). */
  say(text: string, extra: Partial<ChatMessage> = {}) {
    history.set((h) => [...h, { id: uid(), role: "assistant" as const, text, at: Date.now(), ...extra }].slice(-MAX_STORED));
  },

  updateMessage(id: string, patch: Partial<ChatMessage>) {
    history.set((h) => h.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  },

  /** Start "Plan my semester": Tari asks 3 quick preferences (prefilled from free text). */
  startPlanning(prefill: Partial<PlanPrefs> = {}) {
    chatStore.say("Let's plan your semester! Pick three quick preferences and I'll build clash-free plans from the catalog.", { planPicker: prefill });
  },

  async buildPlans(prefs: PlanPrefs, opts: { echo?: boolean } = {}) {
    if (pending.get()) return;
    const day = prefs.dayOff === "none" ? "no day off" : `${prefs.dayOff === "Mon" ? "Mondays" : "Fridays"} off`;
    if (opts.echo !== false)
      history.set((h) => [...h, { id: uid(), role: "user" as const, text: `${prefs.credits} credits, ${day}, ${prefs.style}.`, at: Date.now() }].slice(-MAX_STORED));
    pending.set({ text: "", refs: {}, secs: {} });
    const profile = profileStore.get();
    const exclude = [...myCoursesStore.getAll().map((m) => m.courseId), ...reviewsStore.getMyReviews().map((r) => r.courseId)];
    try {
      const res = await fetch("/api/plan", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ profile, prefs, exclude }),
      });
      const json = (await res.json()) as { ok: boolean; plans?: Plan[]; message?: string; trace?: TraceStep[] };
      pending.set(null);
      if (json.ok && json.plans?.length) {
        const n = json.plans.length;
        chatStore.say(
          `Here ${n === 1 ? "is 1 plan" : `are ${n} plans`} with ${prefs.credits} credits, ${day}, all clash-free and built from the catalog. Hover or tap a plan to preview it on your calendar.`,
          {
            plans: json.plans,
            // Slide 7: the calendar step is part of the trace, and nothing is saved before the student approves.
            trace: [...(json.trace ?? []), { id: "cal", tool: "calendar", input: `${n} plan${n === 1 ? "" : "s"}`, status: "ok", result: "waiting for your approval: nothing saved yet" }],
          },
        );
      } else chatStore.say(json.message || "I couldn't build a plan with those preferences. Try fewer credits or no day off.", { error: true, trace: json.trace });
    } catch {
      pending.set(null);
      chatStore.say("Something went wrong building plans. Try again in a moment.", { error: true });
    }
  },

  /** Credits screenshot -> /api/extract-credits -> editable table bubble. */
  async uploadCredits(file: File) {
    if (pending.get()) return;
    let prepared: Awaited<ReturnType<typeof prepareScreenshot>>;
    try {
      prepared = await prepareScreenshot(file);
    } catch (e) {
      chatStore.say(e instanceof ImageCheckError ? e.message : "I couldn't open that image. Try another screenshot.", { error: true });
      return;
    }
    history.set((h) =>
      [...h, { id: uid(), role: "user" as const, text: "Here's my credits screenshot.", image: prepared.thumb, at: Date.now() }].slice(-MAX_STORED),
    );
    pending.set({ text: "", refs: {}, secs: {} });
    try {
      const form = new FormData();
      form.append("image", prepared.upload, "credits.jpg");
      const res = await fetch("/api/extract-credits", { method: "POST", body: form });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string; categories?: CreditCategory[] };
      pending.set(null);
      if (json.ok && json.categories?.length) {
        chatStore.say("Here's what I read from your screenshot. Check the numbers, fix anything I got wrong, then confirm and I'll save it to your profile.", {
          credits: { categories: json.categories, status: "draft" },
        });
      } else {
        chatStore.say(json.message || "I couldn't read images right now. Please try the upload again in a minute.", { error: true });
      }
    } catch {
      pending.set(null);
      chatStore.say("The upload didn't go through. Check your connection and try again in a minute.", { error: true });
    }
  },

  newChat() {
    controller?.abort();
    controller = null;
    pending.set(null);
    history.set([]);
  },

  async send(text: string, ctx: { page: ChatPage; courseId?: string | null }) {
    const clean = text.trim();
    if (!clean || pending.get()) return;
    if (isTeamMeetingRequest(clean)) {
      history.set((h) => [...h, { id: uid(), role: "user" as const, text: clean, at: Date.now() }].slice(-MAX_STORED));
      chatStore.say("Let's find a time your whole team is free. Pick teammates (or paste their share codes from My Courses) and I'll compare everyone's timetable in code.", {
        teamFinder: {},
      });
      return;
    }
    const plan = parsePlanRequest(clean);
    if (plan) {
      history.set((h) => [...h, { id: uid(), role: "user" as const, text: clean, at: Date.now() }].slice(-MAX_STORED));
      if (plan.credits && plan.dayOff && plan.style) return chatStore.buildPlans(plan as PlanPrefs, { echo: false });
      return chatStore.startPlanning(plan);
    }
    const userMsg: ChatMessage = { id: uid(), role: "user", text: clean, at: Date.now() };
    history.set((h) => [...h, userMsg].slice(-MAX_STORED));
    pending.set({ text: "", refs: {}, secs: {} });

    const myCourses = myCoursesStore.getAll();
    const relevant = new Set([ctx.courseId, ...myCourses.map((m) => m.courseId)].filter(Boolean));
    const userReviews = reviewsStore.getUserReviews().filter((r) => relevant.has(r.courseId));
    const messages = history.get().slice(-12).map((m) => ({ role: m.role, text: m.text }));

    controller = new AbortController();
    const reply: PendingReply = { text: "", refs: {}, secs: {}, trace: [] };
    let failed = false;
    let hadFail = false;
    let fixed = false;
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          messages,
          profile: profileStore.get(),
          tariName: getTariName(),
          page: ctx.page,
          courseId: ctx.courseId ?? null,
          myCourses: myCourses.map((m) => ({ courseId: m.courseId, section: m.section })),
          userReviews,
        }),
      });
      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const ev = JSON.parse(line) as ChatEvent;
          if (ev.t === "text") reply.text += ev.v;
          else if (ev.t === "ref") reply.refs = { ...reply.refs, [ev.course.id]: ev.course };
          else if (ev.t === "sec") reply.secs = { ...reply.secs, [`${ev.section.courseId}:${ev.section.section}`]: ev.section };
          else if (ev.t === "meta") reply.via = ev.model;
          else if (ev.t === "step") {
            reply.trace = upsertStep(reply.trace, ev.step);
            // Tari's face follows the agent: worried on a failed check, relieved when the fix passes.
            if (ev.step.status === "fail" && ev.step.tool === "validate_proposals") {
              hadFail = true;
              reactTari("worried", 60_000);
            } else if (ev.step.status === "ok" && ev.step.tool === "validate_proposals" && hadFail) {
              fixed = true;
              reactTari("relieved", 60_000);
            }
          }
          else if (ev.t === "error") {
            reply.text = ev.v;
            failed = true;
          }
          pending.set({ ...reply });
        }
      }
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      reply.text = "I'm a bit overloaded, try again in a few seconds.";
      failed = true;
    } finally {
      controller = null;
    }
    pending.set(null);
    if (failed || (hadFail && !fixed)) reactTari("worried", 2500);
    else reactTariSequence(hadFail ? [["relieved", 1400], ["happy", 2600]] : [["happy", 2600]]);
    if (!reply.text.trim()) {
      reply.text = "Hmm, I lost my train of thought. Could you ask that again?";
      failed = true;
    }
    history.set((h) =>
      [...h, { id: uid(), role: "assistant" as const, text: reply.text, at: Date.now(), refs: reply.refs, secs: reply.secs, via: reply.via, error: failed, trace: reply.trace?.length ? reply.trace : undefined }].slice(
        -MAX_STORED,
      ),
    );
  },
};
