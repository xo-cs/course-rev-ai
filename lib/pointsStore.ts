"use client";

// Points for honest, useful reviews (demo: stored per browser).
// +10 for a review that passed AI moderation AND covers specifics (workload, exams, teaching style...).
// +2 per "helpful" vote from another person (a different demo sign-in name than the author).
// 0 for low-effort text. At most one rewarded review per course. The rating itself never matters.
import { createLocalStore } from "./localStore";
import { createMemoryStore } from "./memoryStore";
import { getUserId, profileStore } from "./profileStore";
import { reviewsStore } from "./reviewsStore";
import { api, sharedMode } from "./shared";

/** Shared mode: the server ledger (lib/points.ts). Forum points come on top of review points. */
export interface SharedPoints {
  total: number;
  byKind: { review: number; helpful: number; forum: number };
  forumToday: number;
  forumCap: number;
  recent: { at: string; delta: number; kind: string; reason: string }[];
}
const sharedPoints = createMemoryStore<SharedPoints | null>(null);
/** The Tari look saved on the server (Part 3), kept here because /api/data/me returns both. */
export const sharedLook = createMemoryStore<unknown>(null);

export const REVIEW_POINTS = 10;
export const HELPFUL_POINTS = 2;
export const UNLOCK_NAME_AT = 30;

interface Rewarded {
  reviewId: string;
  at: string;
  specifics: string[];
}

const rewarded = createLocalStore<Record<string, Rewarded>>("crai.points.rewarded.v1", {});
/** reviewId -> names of the people who marked it helpful. */
const voters = createLocalStore<Record<string, string[]>>("crai.points.voters.v1", {});

const norm = (s: string | null | undefined) => (s ?? "").trim().toLowerCase();

function compute(rw: Record<string, Rewarded>, vt: Record<string, string[]>) {
  const me = getUserId();
  const mine = reviewsStore.getUserReviews().filter((r) => r.authorId === me);
  const reviewPts = Object.keys(rw).length * REVIEW_POINTS;
  let helpfulVotes = 0;
  for (const r of mine) helpfulVotes += (vt[r.id] ?? []).filter((v) => v && norm(v) !== norm(r.reviewer.name)).length;
  return { total: reviewPts + helpfulVotes * HELPFUL_POINTS, rewardedReviews: Object.keys(rw).length, helpfulVotes };
}

function fromShared(p: SharedPoints | null) {
  const b = p?.byKind ?? { review: 0, helpful: 0, forum: 0 };
  return { total: p?.total ?? 0, rewardedReviews: Math.round(b.review / REVIEW_POINTS), helpfulVotes: Math.round(b.helpful / HELPFUL_POINTS), forum: b.forum, forumToday: p?.forumToday ?? 0, forumCap: p?.forumCap ?? 30 };
}

export const pointsStore = {
  usePoints() {
    const mode = sharedMode.useValue();
    const sp = sharedPoints.useValue();
    const rw = rewarded.useValue();
    const vt = voters.useValue();
    reviewsStore.useUserReviews(); // re-render when reviews change
    return mode === "shared" ? fromShared(sp) : { ...compute(rw, vt), forum: 0, forumToday: 0, forumCap: 30 };
  },
  get: () => (sharedMode.get() === "shared" ? fromShared(sharedPoints.get()) : { ...compute(rewarded.get(), voters.get()), forum: 0, forumToday: 0, forumCap: 30 }),
  useRecent: () => sharedPoints.useValue()?.recent ?? [],

  /** Shared mode: reload the person's points (and saved Tari look) from the server. */
  async hydrate() {
    if (sharedMode.get() !== "shared") return;
    const { ok, data } = await api<{ shared?: boolean; points?: SharedPoints | null; look?: unknown }>("/api/data/me");
    if (!ok || !data.shared) return;
    sharedPoints.set(data.points ?? null);
    sharedLook.set(data.look ?? null);
  },

  /**
   * Called after a review is saved. Returns the points earned now (0 or 10) and why.
   * Only reviews that passed moderation ("ok") can earn points; one per course.
   */
  awardReview(courseId: string, reviewId: string, verdict: { status: string; useful?: boolean; specifics?: string[] }) {
    if (verdict.status !== "ok") return { points: 0, why: "pending" as const };
    if (rewarded.get()[courseId]) return { points: 0, why: "already" as const };
    if (!verdict.useful) return { points: 0, why: "low-effort" as const };
    rewarded.set((r) => ({ ...r, [courseId]: { reviewId, at: new Date().toISOString(), specifics: verdict.specifics ?? [] } }));
    return { points: REVIEW_POINTS, why: "useful" as const };
  },

  /**
   * Record who marked a review helpful (called with the toggle). Returns the points the author earned now:
   * only for reviews written in this browser, and only when the voter is someone else (by demo sign-in name;
   * the stored real name is used, so anonymous reviews work too).
   */
  toggleVoter(reviewId: string, nowMarked: boolean) {
    const voter = profileStore.get().name?.trim() || "";
    voters.set((v) => {
      const list = (v[reviewId] ?? []).filter((n) => norm(n) !== norm(voter));
      return { ...v, [reviewId]: nowMarked && voter ? [...list, voter] : list };
    });
    const raw = reviewsStore.getUserReviews().find((r) => r.id === reviewId);
    const mine = raw && raw.authorId === getUserId();
    return nowMarked && mine && voter && norm(voter) !== norm(raw.reviewer.name) ? HELPFUL_POINTS : 0;
  },
};
