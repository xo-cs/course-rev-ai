"use client";

// User-written reviews, helpful votes, reports and hidden flags.
// Two modes (see lib/shared.ts):
//  - shared: the server (Redis) is the source of truth; these stores are an in-memory cache of it,
//    refreshed on load, on focus and after every write. A review posted on one phone shows on another.
//  - local: no shared store connected, everything stays in localStorage like the MVP (never breaks).
import { useMemo } from "react";
import { createLocalStore } from "./localStore";
import { createMemoryStore } from "./memoryStore";
import { getUserId, profileStore } from "./profileStore";
import { api, isShared, sharedMode } from "./shared";
import { addReview, emptyTotals } from "./stats";
import type { ModerationStatus, Review, StatTotals } from "./types";

type Reports = Record<string, { count: number; reasons: string[] }>;

const local = {
  reviews: createLocalStore<Review[]>("crai.reviews.v2", []),
  helpful: createLocalStore<Record<string, number>>("crai.helpful.v1", {}),
  helpfulMine: createLocalStore<Record<string, true>>("crai.helpful.mine.v1", {}),
  reports: createLocalStore<Reports>("crai.reports.v1", {}),
  reportedMine: createLocalStore<Record<string, string>>("crai.reports.mine.v1", {}),
  /** Admin hide/unhide (local mode: per browser). */
  hidden: createLocalStore<Record<string, true>>("crai.hidden.v1", {}),
};
const shared = {
  reviews: createMemoryStore<Review[]>([]),
  helpful: createMemoryStore<Record<string, number>>({}),
  helpfulMine: createMemoryStore<Record<string, true>>({}),
  reports: createMemoryStore<Reports>({}),
  /** Reported in this browser (the server also blocks a second report by the same person). */
  reportedMine: createLocalStore<Record<string, string>>("crai.reports.mine.shared.v1", {}),
  hidden: createMemoryStore<Record<string, true>>({}),
};
const pick = () => (isShared() ? shared : local);
/** Subscribe to the mode too, so components switch caches once the probe answers. */
function useStore<K extends keyof typeof local>(k: K) {
  const mode = sharedMode.useValue();
  const l = local[k].useValue();
  const s = shared[k].useValue();
  return (mode === "shared" ? s : l) as ReturnType<(typeof local)[K]["get"]>;
}

const toSet = (ids: string[]) => Object.fromEntries(ids.map((id) => [id, true as const]));

export type ReviewInput = Omit<Review, "id" | "createdAt" | "updatedAt" | "isSample" | "authorId">;

export type SharedSaveResult =
  | { ok: true; review: Review; awarded: number; useful: boolean; specifics: string[]; pending: boolean; points: number }
  | { ok: false; status: number; error: string; suggestion?: string };

let adminView = false;

export const reviewsStore = {
  /** Asks the server whether a shared store is connected and loads its data. Safe to call often. */
  async hydrate() {
    if (adminView) return reviewsStore.hydrateAdmin();
    const { ok, data } = await api<{ shared?: boolean; reviews?: Review[]; hidden?: string[]; helpful?: Record<string, number>; votedByMe?: string[] }>("/api/data/reviews");
    if (!ok) return; // network trouble: keep whatever mode we had
    if (!data.shared) return sharedMode.set("local");
    shared.reviews.set(data.reviews ?? []);
    shared.hidden.set(toSet(data.hidden ?? []));
    shared.helpful.set(data.helpful ?? {});
    shared.helpfulMine.set(toSet(data.votedByMe ?? []));
    sharedMode.set("shared");
  },

  /** Admin dashboard: raw reviews (incl. anonymous authors' names), reports and hidden flags. */
  async hydrateAdmin() {
    adminView = true;
    const { ok, data } = await api<{ shared?: boolean; reviews?: Review[]; hidden?: string[]; reports?: Reports }>("/api/admin/data");
    if (!ok) return;
    if (!data.shared) return sharedMode.set("local");
    shared.reviews.set(data.reviews ?? []);
    shared.hidden.set(toSet(data.hidden ?? []));
    shared.reports.set(data.reports ?? {});
    sharedMode.set("shared");
  },
  leaveAdmin() {
    adminView = false;
  },

  /** Reviews to show: in shared mode everyone's, in local mode the ones written in this browser. */
  useUserReviews: () => useStore("reviews"),
  getUserReviews: () => pick().reviews.get(),
  /** Only the current person's reviews (any mode). */
  getMyReviews: () => pick().reviews.get().filter((r) => r.authorId === getUserId()),

  /** The current user's review for a course (one per student per course). */
  mine(courseId: string, list = pick().reviews.get()) {
    const me = getUserId();
    return list.find((r) => r.courseId === courseId && r.authorId === me);
  },

  /** Local mode: create or update the current user's review for this course. */
  save(input: ReviewInput, moderation: ModerationStatus): Review {
    const me = getUserId();
    const today = new Date().toISOString().slice(0, 10);
    const existing = reviewsStore.mine(input.courseId, local.reviews.get());
    const review: Review = existing
      ? { ...existing, ...input, moderation, updatedAt: today }
      : {
          ...input,
          moderation,
          id: `u_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
          authorId: me,
          createdAt: today,
          isSample: false,
        };
    local.reviews.set((prev) => [review, ...prev.filter((r) => r.id !== review.id)]);
    return review;
  },

  /** Shared mode: the server re-checks moderation (signed ticket from /api/moderate) and awards points. */
  async saveShared(input: ReviewInput, ticket: string): Promise<SharedSaveResult> {
    const { ok, status, data } = await api<Record<string, unknown>>("/api/data/reviews", { body: { review: input, ticket } });
    if (!ok) return { ok: false, status, error: String(data.error ?? "Couldn't post right now. Try again."), suggestion: data.suggestion ? String(data.suggestion) : undefined };
    const review = data.review as Review;
    shared.reviews.set((prev) => [review, ...prev.filter((r) => r.id !== review.id)]);
    void reviewsStore.hydrate();
    return { ok: true, review, awarded: Number(data.awarded ?? 0), useful: Boolean(data.useful), specifics: (data.specifics as string[]) ?? [], pending: Boolean(data.pending), points: Number(data.points ?? 0) };
  },

  remove(id: string) {
    local.reviews.set((prev) => prev.filter((r) => r.id !== id));
  },

  useHelpfulCounts: () => useStore("helpful"),
  useMarkedHelpful: () => useStore("helpfulMine"),
  /** Returns the points the author earned now (shared mode reports the server's award). */
  async toggleHelpful(reviewId: string): Promise<{ points: number; error?: string }> {
    const s = pick();
    const marked = Boolean(s.helpfulMine.get()[reviewId]);
    if (isShared() && !profileStore.get().name?.trim()) return { points: 0, error: "Sign in (demo) with your name to vote." };
    s.helpfulMine.set((m) => {
      const next = { ...m };
      if (marked) delete next[reviewId];
      else next[reviewId] = true;
      return next;
    });
    s.helpful.set((c) => ({ ...c, [reviewId]: Math.max(0, (c[reviewId] ?? 0) + (marked ? -1 : 1)) }));
    if (!isShared()) return { points: 0 };
    const { ok, data } = await api<{ count?: number; points?: number }>("/api/data/helpful", { body: { reviewId, on: !marked } });
    if (ok && typeof data.count === "number") shared.helpful.set((c) => ({ ...c, [reviewId]: data.count! }));
    return { points: ok ? Math.max(0, Number(data.points ?? 0)) : 0 };
  },

  useReports: () => useStore("reports"),
  useReportedByMe: () => useStore("reportedMine"),
  report(reviewId: string, reason: string, kind = "review") {
    const s = pick();
    if (s.reportedMine.get()[reviewId]) return;
    s.reportedMine.set((m) => ({ ...m, [reviewId]: reason }));
    if (isShared()) {
      void api("/api/data/report", { body: { targetId: reviewId, reason, kind } });
      return;
    }
    local.reports.set((r) => ({
      ...r,
      [reviewId]: { count: (r[reviewId]?.count ?? 0) + 1, reasons: [...(r[reviewId]?.reasons ?? []), reason] },
    }));
  },

  useHidden: () => useStore("hidden"),
  setHidden(reviewId: string, hidden: boolean) {
    pick().hidden.set((h) => {
      const next = { ...h };
      if (hidden) next[reviewId] = true;
      else delete next[reviewId];
      return next;
    });
    if (isShared()) void api("/api/admin/hide", { body: { targetId: reviewId, hidden } });
  },
};

/** Seed totals (computed on the server) merged with the user-written reviews. */
export function useMergedTotals(seed: Record<string, StatTotals>) {
  const mine = reviewsStore.useUserReviews();
  const hidden = reviewsStore.useHidden();
  return useMemo(() => {
    const visible = mine.filter((r) => !hidden[r.id] && r.moderation !== "hidden");
    if (!visible.length) return seed;
    const out = { ...seed };
    for (const r of visible) out[r.courseId] = addReview(out[r.courseId] ?? emptyTotals(), r);
    return out;
  }, [seed, mine, hidden]);
}
