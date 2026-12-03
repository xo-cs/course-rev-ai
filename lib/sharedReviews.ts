// Course reviews, helpful votes, reports and hidden flags in the shared store (server only).
import "server-only";
import { cleanReviews } from "./apiInput";
import { db, uid } from "./db";
import type { DemoUser } from "./identity";
import { moderateText, verifyTicket } from "./moderation";
import { award, claimCourseReward, POINTS, revoke } from "./points";
import { publicReview } from "./reviewDisplay";
import type { Review } from "./types";

/** Review as stored: the author key lets one person edit from any device. */
export type StoredReview = Review & { authorKey?: string };

export async function allReviews() {
  return Object.values(await db.hgetall<StoredReview>("reviews"));
}

export async function hiddenIds() {
  return db.hgetall<boolean>("hidden");
}

/** What a student's browser receives: hidden ones removed (except their own), anonymous names stripped (except their own). */
export async function reviewsForStudent(user: DemoUser | null) {
  const [list, hidden, helpful] = await Promise.all([allReviews(), hiddenIds(), db.hgetall<string[]>("helpful")]);
  const mine = (r: StoredReview) => Boolean(user && (r.authorKey === user.key || (user.browserId && r.authorId === user.browserId)));
  return {
    reviews: list
      .filter((r) => mine(r) || (!hidden[r.id] && r.moderation !== "hidden"))
      .map((r) => {
        const { authorKey, ...rest } = r;
        void authorKey;
        return mine(r) ? { ...rest, authorId: user?.browserId || rest.authorId } : { ...publicReview(rest), authorId: undefined };
      }),
    hidden: Object.keys(hidden),
    helpful: Object.fromEntries(Object.entries(helpful).map(([id, v]) => [id, v.length])),
    votedByMe: user ? Object.entries(helpful).filter(([, v]) => v.includes(user.key)).map(([id]) => id) : [],
  };
}

export type SaveResult =
  | { ok: true; review: Review; awarded: number; useful: boolean; specifics: string[]; pending: boolean }
  | { ok: false; status: number; reason: string; suggestion?: string };

/** Create or update the person's review of a course. Moderation verdict from a signed ticket, or checked now. */
export async function saveReview(user: DemoUser, raw: unknown, ticket: string): Promise<SaveResult> {
  const [input] = cleanReviews([raw], 1);
  if (!input?.courseId || input.text.trim().length < 30) return { ok: false, status: 400, reason: "The review needs a course and at least 30 characters." };
  const text = input.text.slice(0, 1500).trim();
  const v = verifyTicket(text, ticket) ?? (await moderateText(text, "review", input.tags));
  if (!v.allowed) {
    const full = "reason" in v ? (v as { reason: string; suggestion: string }) : { reason: "This review breaks the community rules.", suggestion: "" };
    return { ok: false, status: 422, reason: full.reason, suggestion: full.suggestion };
  }
  const list = await allReviews();
  const existing = list.find((r) => r.courseId === input.courseId && (r.authorKey === user.key || (user.browserId && r.authorId === user.browserId)));
  const today = new Date().toISOString().slice(0, 10);
  const review: StoredReview = {
    ...input,
    text,
    reviewer: { ...input.reviewer, name: user.name },
    id: existing?.id ?? uid("u"),
    authorId: user.browserId || existing?.authorId,
    authorKey: user.key,
    createdAt: existing?.createdAt ?? today,
    updatedAt: existing ? today : undefined,
    isSample: false,
    moderation: v.pending ? "pending" : "ok",
  };
  await db.hset("reviews", review.id, review);
  let awarded = 0;
  if (!v.pending && v.useful && (await claimCourseReward(user.key, review.courseId, review.id))) {
    awarded = await award(user.key, POINTS.courseReview, "review", `Useful review of ${review.courseId}`);
  }
  const { authorKey, ...out } = review;
  void authorKey;
  return { ok: true, review: out, awarded, useful: v.useful, specifics: v.specifics, pending: Boolean(v.pending) };
}

/** Toggle a helpful vote. +2 to the author when the voter is someone else (by demo name). */
export async function toggleHelpful(user: DemoUser, reviewId: string, on: boolean) {
  const voters = (await db.hget<string[]>("helpful", reviewId)) ?? [];
  const had = voters.includes(user.key);
  const next = on ? [...new Set([...voters, user.key])] : voters.filter((v) => v !== user.key);
  await db.hset("helpful", reviewId, next);
  let points = 0;
  if (on !== had) {
    const r = await db.hget<StoredReview>("reviews", reviewId);
    if (r?.authorKey && r.authorKey !== user.key) {
      points = on ? await award(r.authorKey, POINTS.courseHelpful, "helpful", `Helpful vote on ${r.courseId}`) : -(await revoke(r.authorKey, POINTS.courseHelpful, "helpful", "Helpful vote removed"));
    }
  }
  return { count: next.length, points };
}

/** One report per person per item (reviews, posts, replies, messages, files). */
export async function report(user: DemoUser, targetId: string, reason: string, kind: string) {
  const by = (await db.hget<string[]>("reportedBy", targetId)) ?? [];
  if (by.includes(user.key)) return false;
  await db.hset("reportedBy", targetId, [...by, user.key]);
  const cur = (await db.hget<{ count: number; reasons: string[]; kind: string }>("reports", targetId)) ?? { count: 0, reasons: [], kind };
  await db.hset("reports", targetId, { count: cur.count + 1, reasons: [...cur.reasons, reason].slice(-20), kind });
  return true;
}

export async function setHidden(targetId: string, hidden: boolean) {
  if (hidden) await db.hset("hidden", targetId, true);
  else await db.hdel("hidden", targetId);
}
