// Points ledger in the shared store (server only). Points reward useful contributions, never a good
// or bad rating. Forum points (posts, replies, topic reviews, upvotes received) are capped per day.
import "server-only";
import { db } from "./db";

export const POINTS = {
  courseReview: 10, // useful course review (once per course)
  courseHelpful: 2, // helpful vote on a course review, from someone else
  forumPost: 2, // post or reply that passed moderation
  topicReviewUseful: 5, // useful Dorms / Food / Clubs review
  upvoteReceived: 2,
} as const;
export const FORUM_DAILY_CAP = 30;

export type PointKind = "review" | "helpful" | "forum";
export interface PointEvent {
  at: string;
  delta: number;
  kind: PointKind;
  reason: string;
}

const today = () => new Date().toISOString().slice(0, 10);

/** Adds points (forum kind respects the daily cap). Returns what was actually awarded. */
export async function award(userKey: string, delta: number, kind: PointKind, reason: string) {
  if (!userKey || delta <= 0) return 0;
  let give = delta;
  if (kind === "forum") {
    const used = Number((await db.get<number>(`pts:${userKey}:day:${today()}`)) ?? 0);
    give = Math.max(0, Math.min(delta, FORUM_DAILY_CAP - used));
    if (!give) return 0;
    await db.incrBy(`pts:${userKey}:day:${today()}`, give, 2 * 86_400);
  }
  await db.incrBy(`pts:${userKey}:total`, give);
  await db.incrBy(`pts:${userKey}:k:${kind}`, give);
  await db.rpush(`pts:${userKey}:events`, { at: new Date().toISOString(), delta: give, kind, reason } satisfies PointEvent);
  return give;
}

/** Removes points (e.g. an upvote taken back). Never below zero. */
export async function revoke(userKey: string, delta: number, kind: PointKind, reason: string) {
  const total = Number((await db.get<number>(`pts:${userKey}:total`)) ?? 0);
  const take = Math.min(delta, total);
  if (take <= 0) return 0;
  await db.incrBy(`pts:${userKey}:total`, -take);
  await db.incrBy(`pts:${userKey}:k:${kind}`, -take);
  await db.rpush(`pts:${userKey}:events`, { at: new Date().toISOString(), delta: -take, kind, reason } satisfies PointEvent);
  return take;
}

export async function pointsOf(userKey: string) {
  const [total, review, helpful, forum, forumToday, events] = await Promise.all([
    db.get<number>(`pts:${userKey}:total`),
    db.get<number>(`pts:${userKey}:k:review`),
    db.get<number>(`pts:${userKey}:k:helpful`),
    db.get<number>(`pts:${userKey}:k:forum`),
    db.get<number>(`pts:${userKey}:day:${today()}`),
    db.lrange<PointEvent>(`pts:${userKey}:events`, -15, -1),
  ]);
  return {
    total: Number(total ?? 0),
    byKind: { review: Number(review ?? 0), helpful: Number(helpful ?? 0), forum: Number(forum ?? 0) },
    forumToday: Number(forumToday ?? 0),
    forumCap: FORUM_DAILY_CAP,
    recent: events.reverse(),
  };
}

/** Once per course: returns true if this is the first rewarded review of the course for this person. */
export async function claimCourseReward(userKey: string, courseId: string, reviewId: string) {
  const prev = await db.hget<string>(`pts:${userKey}:courses`, courseId);
  if (prev) return false;
  await db.hset(`pts:${userKey}:courses`, courseId, reviewId);
  return true;
}
