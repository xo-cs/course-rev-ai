// Campus forum (server only): posts, replies, upvotes, solved marks, moderation and points.
// Stored in the shared store (lib/db.ts); sample posts come from lib/forumSeed.ts and are never stored.
import "server-only";
import { db, uid } from "./db";
import { isOurBlobUrl, deleteFiles } from "./files";
import { seedPosts, seedReplies } from "./forumSeed";
import { boardOf, FORUM_TAGS, type BoardId, type ForumPost, type ForumReply } from "./forumTypes";
import type { DemoUser } from "./identity";
import { moderateImageUrl, moderateText } from "./moderation";
import { award, POINTS, revoke } from "./points";

type StoredPost = Omit<ForumPost, "votes" | "replyCount" | "mine" | "votedByMe"> & { authorKey: string };
type StoredReply = Omit<ForumReply, "votes" | "mine" | "votedByMe"> & { authorKey: string };

const SEED_POSTS = seedPosts();
const SEED_REPLIES = seedReplies();
const seedVotes = new Map<string, number>([...SEED_POSTS.map((p) => [p.id, p.votes] as const), ...SEED_REPLIES.map((r) => [r.id, r.votes] as const)]);

const repliesKey = (postId: string) => `forum:r:${postId}`;

async function storedPosts() {
  return Object.values(await db.hgetall<StoredPost>("forum:posts"));
}
async function storedReplies(postId: string) {
  return db.lrange<StoredReply>(repliesKey(postId));
}
async function votesFor() {
  return db.hgetall<string[]>("forum:votes");
}
/** Photos are served by /api/files/forum, which checks the post is visible (raw blob URLs never leave the server). */
const photoHref = (postId: string) => `/api/files/forum?post=${encodeURIComponent(postId)}`;

const isMine = (x: { authorKey?: string }, user: DemoUser | null) => Boolean(user && x.authorKey === user.key);

function viewPost(p: StoredPost | ForumPost, votes: Record<string, string[]>, replyCount: number, user: DemoUser | null): ForumPost {
  const voters = votes[p.id] ?? [];
  const { authorKey, ...rest } = p as StoredPost;
  void authorKey;
  return {
    ...rest,
    photo: rest.photo ? photoHref(p.id) : undefined,
    votes: (seedVotes.get(p.id) ?? 0) + voters.length,
    replyCount,
    mine: isMine(p as StoredPost, user),
    votedByMe: Boolean(user && voters.includes(user.key)),
  };
}
function viewReply(r: StoredReply | ForumReply, votes: Record<string, string[]>, user: DemoUser | null): ForumReply {
  const voters = votes[r.id] ?? [];
  const { authorKey, ...rest } = r as StoredReply;
  void authorKey;
  return { ...rest, votes: (seedVotes.get(r.id) ?? 0) + voters.length, mine: isMine(r as StoredReply, user), votedByMe: Boolean(user && voters.includes(user.key)) };
}

/** Visible to this viewer: not hidden by admin, and checked (pending ones only for their author). */
const visible = (x: { id: string; pending?: boolean; authorKey?: string }, hidden: Record<string, boolean>, user: DemoUser | null) =>
  !hidden[x.id] && (!x.pending || isMine(x, user));

export async function listBoard(board: BoardId | "all", user: DemoUser | null, q = "") {
  const [stored, votes, hidden] = await Promise.all([storedPosts(), votesFor(), db.hgetall<boolean>("hidden")]);
  void recheckPending(stored);
  const counts = new Map<string, number>();
  await Promise.all(stored.map(async (p) => counts.set(p.id, (await storedReplies(p.id)).filter((r) => visible(r, hidden, user)).length)));
  const extraSeedReplies = await Promise.all(SEED_POSTS.map(async (p) => [p.id, (await storedReplies(p.id)).filter((r) => visible(r, hidden, user)).length] as const));
  const seedExtra = new Map(extraSeedReplies);
  const needle = q.trim().toLowerCase();
  const all = [
    ...stored.filter((p) => visible(p, hidden, user)).map((p) => viewPost(p, votes, counts.get(p.id) ?? 0, user)),
    ...SEED_POSTS.filter((p) => !hidden[p.id]).map((p) => viewPost(p, votes, p.replyCount + (seedExtra.get(p.id) ?? 0), user)),
  ]
    .filter((p) => board === "all" || p.board === board)
    .filter((p) => !needle || `${p.title} ${p.text} ${p.topic ?? ""} ${p.tags.join(" ")}`.toLowerCase().includes(needle));
  // Newest first, samples after real posts of the same day.
  return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getThread(postId: string, user: DemoUser | null) {
  const [hidden, votes] = await Promise.all([db.hgetall<boolean>("hidden"), votesFor()]);
  const stored = await db.hget<StoredPost>("forum:posts", postId);
  const seed = SEED_POSTS.find((p) => p.id === postId);
  const base = stored ?? seed;
  if (!base || (stored ? !visible(stored, hidden, user) : hidden[postId])) return null;
  const replies = [...SEED_REPLIES.filter((r) => r.postId === postId), ...(await storedReplies(postId))].filter((r) => visible(r as StoredReply, hidden, user));
  if (stored) void recheckPending([stored], replies.filter((r): r is StoredReply => "authorKey" in r));
  const tariAnswered = Boolean(await db.get<string>(`forum:tari:${postId}`));
  const post = viewPost({ ...base, tariAnswered }, votes, replies.length, user);
  return { post, replies: replies.map((r) => viewReply(r, votes, user)) };
}

/** Topic and title together, for the posts index (search / Tari). */
export async function searchForum(query: string, limit = 6) {
  const words = query.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [];
  const stop = new Set(["the", "and", "for", "you", "are", "how", "what", "where", "when", "can", "there", "with", "this", "that", "any", "about", "tari", "does", "have", "should", "which", "who"]);
  const terms = [...new Set(words.filter((w) => !stop.has(w)))];
  if (!terms.length) return [];
  const [stored, hidden] = await Promise.all([storedPosts(), db.hgetall<boolean>("hidden")]);
  const posts = [...stored.filter((p) => !p.pending && !hidden[p.id]), ...SEED_POSTS.filter((p) => !hidden[p.id])];
  const scored = await Promise.all(
    posts.map(async (p) => {
      const replies = [...SEED_REPLIES.filter((r) => r.postId === p.id), ...(await storedReplies(p.id))].filter((r) => !r.pending && !hidden[r.id] && !r.isTari);
      const hay = `${p.title} ${p.topic ?? ""} ${p.text} ${p.tags.join(" ")} ${replies.map((r) => r.text).join(" ")}`.toLowerCase();
      const score = terms.reduce((n, t) => n + (hay.includes(t) ? (p.title.toLowerCase().includes(t) ? 2 : 1) : 0), 0);
      return { p, replies, score };
    }),
  );
  return scored
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ p, replies }) => ({
      id: p.id,
      board: p.board,
      title: p.title,
      topic: p.topic,
      rating: p.rating,
      text: p.text.slice(0, 500),
      solved: Boolean(p.solved),
      replies: replies.slice(0, 4).map((r) => ({ text: r.text.slice(0, 300), accepted: r.id === p.acceptedReplyId })),
    }));
}

export type ForumResult<T> = { ok: true; value: T; awarded: number } | { ok: false; status: number; error: string; suggestion?: string };

const blocked = (reason: string, suggestion: string): ForumResult<never> => ({
  ok: false,
  status: 422,
  error: reason || "This doesn't fit the community rules yet.",
  suggestion: suggestion || "Try rephrasing it kindly and without personal details. You can post again right away.",
});

export async function createPost(
  user: DemoUser,
  input: { board: string; title: string; text: string; tags: string[]; topic?: string; rating?: number; photo?: string },
): Promise<ForumResult<ForumPost>> {
  const board = boardOf(input.board);
  if (!board) return { ok: false, status: 400, error: "Unknown board." };
  const title = input.title.trim().slice(0, 120);
  const text = input.text.trim().slice(0, 2000);
  const topic = board.kind === "topic" ? (input.topic ?? "").trim().slice(0, 80) : undefined;
  const rating = board.kind === "topic" ? Math.round(Number(input.rating)) : undefined;
  if (title.length < 5) return { ok: false, status: 400, error: "Add a title (at least 5 characters)." };
  if (text.length < (board.kind === "topic" ? 30 : 10)) return { ok: false, status: 400, error: board.kind === "topic" ? "Write at least 30 characters so others learn something." : "Add a few more words to your question." };
  if (board.kind === "topic" && (!topic || !rating || rating < 1 || rating > 5)) return { ok: false, status: 400, error: `Add the ${board.topicLabel?.toLowerCase()} and a 1-5 rating.` };
  const allowedTags = FORUM_TAGS[board.id];
  const tags = [...new Set(input.tags.map((t) => t.trim().toLowerCase().slice(0, 24)).filter(Boolean))].slice(0, 5).filter((t) => allowedTags.includes(t) || /^[\p{L}\p{N} -]{2,24}$/u.test(t));
  const photo = input.photo && isOurBlobUrl(input.photo) && new URL(input.photo).pathname.startsWith("/forum/") && board.kind === "topic" ? input.photo : undefined;

  const v = await moderateText(`${topic ? `${topic}\n` : ""}${title}\n${text}`, board.kind === "topic" ? "topic" : "post", tags);
  if (!v.allowed) return blocked(v.reason, v.suggestion);
  let pending = Boolean(v.pending);
  if (photo) {
    const iv = await moderateImageUrl(photo);
    if (!iv.allowed) {
      void deleteFiles([photo]);
      return blocked(iv.reason || "This photo can't be posted.", iv.suggestion || "Try a photo of the place itself, without people's faces or personal details.");
    }
    pending ||= Boolean(iv.pending);
  }
  const post: StoredPost = { id: uid("p"), board: board.id, title, text, tags, topic, rating, photo, authorName: user.name, authorKey: user.key, createdAt: new Date().toISOString(), pending: pending || undefined };
  await db.hset("forum:posts", post.id, post);
  const awarded = pending ? 0 : await awardForPost(user.key, board.kind === "topic" && v.useful, title);
  return { ok: true, value: viewPost(post, {}, 0, user), awarded };
}

/** +5 for a useful topic review, +2 for any other post or reply (forum daily cap applies). */
function awardForPost(userKey: string, usefulTopic: boolean, title: string) {
  return usefulTopic
    ? award(userKey, POINTS.topicReviewUseful, "forum", `Helpful review: ${title.slice(0, 40)}`)
    : award(userKey, POINTS.forumPost, "forum", `Post: ${title.slice(0, 40)}`);
}

export async function createReply(user: DemoUser, postId: string, rawText: string): Promise<ForumResult<ForumReply>> {
  const thread = await getThread(postId, user);
  if (!thread) return { ok: false, status: 404, error: "This post is gone." };
  const text = rawText.trim().slice(0, 1500);
  if (text.length < 2) return { ok: false, status: 400, error: "Write a reply first." };
  const v = await moderateText(text, "reply");
  if (!v.allowed) return blocked(v.reason, v.suggestion);
  const reply: StoredReply = { id: uid("r"), postId, text, authorName: user.name, authorKey: user.key, createdAt: new Date().toISOString(), pending: v.pending || undefined };
  await db.rpush(repliesKey(postId), reply);
  const awarded = v.pending ? 0 : await award(user.key, POINTS.forumPost, "forum", `Reply in "${thread.post.title.slice(0, 40)}"`);
  return { ok: true, value: viewReply(reply, {}, user), awarded };
}

/** Tari's reply (from the forum agent). Answers once per thread. */
export async function claimTari(postId: string) {
  const key = `forum:tari:${postId}`;
  if (await db.get(key)) return false;
  await db.set(key, new Date().toISOString());
  return true;
}
export async function releaseTari(postId: string) {
  await db.del(`forum:tari:${postId}`);
}
export async function saveTariReply(postId: string, reply: Pick<ForumReply, "text" | "trace" | "sources">) {
  const r: StoredReply = { id: uid("t"), postId, authorName: "Tari", authorKey: "tari", isTari: true, createdAt: new Date().toISOString(), ...reply };
  await db.rpush(repliesKey(postId), r);
  return viewReply(r, {}, null);
}

async function findAuthor(id: string): Promise<{ authorKey?: string; title: string } | null> {
  const post = await db.hget<StoredPost>("forum:posts", id);
  if (post) return { authorKey: post.authorKey, title: post.title };
  if (SEED_POSTS.some((p) => p.id === id) || SEED_REPLIES.some((r) => r.id === id)) return { title: "sample" };
  return null;
}

/** Upvote a post or reply. +2 to the author (not for your own, not for samples). */
export async function vote(user: DemoUser, targetId: string, postId: string, on: boolean) {
  let author = await findAuthor(targetId);
  if (!author) {
    const reply = (await storedReplies(postId)).find((r) => r.id === targetId);
    if (!reply) return { ok: false as const, error: "Not found" };
    author = { authorKey: reply.authorKey, title: reply.text.slice(0, 40) };
  }
  if (author.authorKey && author.authorKey === user.key) return { ok: false as const, error: "You can't upvote your own post." };
  const voters = (await db.hget<string[]>("forum:votes", targetId)) ?? [];
  const had = voters.includes(user.key);
  const next = on ? [...new Set([...voters, user.key])] : voters.filter((k) => k !== user.key);
  await db.hset("forum:votes", targetId, next);
  if (on !== had && author.authorKey && author.authorKey !== "tari") {
    if (on) await award(author.authorKey, POINTS.upvoteReceived, "forum", `Upvote on "${author.title}"`);
    else await revoke(author.authorKey, POINTS.upvoteReceived, "forum", "Upvote removed");
  }
  return { ok: true as const, votes: (seedVotes.get(targetId) ?? 0) + next.length, votedByMe: on };
}

/** Only the author marks their question solved (optionally accepting one reply). */
export async function setSolved(user: DemoUser, postId: string, solved: boolean, acceptedReplyId?: string) {
  const post = await db.hget<StoredPost>("forum:posts", postId);
  if (!post || post.authorKey !== user.key) return false;
  await db.hset("forum:posts", postId, { ...post, solved, acceptedReplyId: solved ? acceptedReplyId : undefined });
  return true;
}

/** Items the AI check couldn't reach at posting time get re-checked later (a few at a time). */
async function recheckPending(posts: StoredPost[], replies: StoredReply[] = []) {
  const todo = [...posts.filter((p) => p.pending), ...replies.filter((r) => r.pending)].slice(0, 2);
  for (const x of todo) {
    const lock = `forum:recheck:${x.id}`;
    if (await db.get(lock)) continue;
    await db.set(lock, 1, 60);
    if ("board" in x) {
      const v = await moderateText(`${x.topic ? `${x.topic}\n` : ""}${x.title}\n${x.text}`, x.topic ? "topic" : "post", x.tags);
      if (v.pending) continue;
      if (!v.allowed) {
        await db.hset("hidden", x.id, true);
        continue;
      }
      await db.hset("forum:posts", x.id, { ...x, pending: undefined });
      await awardForPost(x.authorKey, Boolean(x.topic) && v.useful, x.title);
    } else {
      const v = await moderateText(x.text, "reply");
      if (v.pending) continue;
      if (!v.allowed) await db.hset("hidden", x.id, true);
      else {
        const list = await storedReplies(x.postId);
        // Lists can't be edited in place: rewrite it with the reply marked as checked.
        await db.del(repliesKey(x.postId));
        for (const r of list) await db.rpush(repliesKey(x.postId), r.id === x.id ? { ...r, pending: undefined } : r);
        await award(x.authorKey, POINTS.forumPost, "forum", "Reply");
      }
    }
  }
}

/** Admin: every post and reply with real author names, reports and hidden flags. */
export async function adminForum() {
  const [stored, hidden, reports, votes] = await Promise.all([storedPosts(), db.hgetall<boolean>("hidden"), db.hgetall<{ count: number; reasons: string[] }>("reports"), votesFor()]);
  const posts = [...stored, ...SEED_POSTS];
  const items: { id: string; postId: string; type: "post" | "reply"; board: string; title: string; text: string; author: string; createdAt: string; photo?: string; pending?: boolean; isSample?: boolean; isTari?: boolean; hidden: boolean; reports: number; reasons: string[]; votes: number }[] = [];
  for (const p of posts) {
    items.push({ id: p.id, postId: p.id, type: "post", board: p.board, title: p.title, text: p.text, author: p.authorName, createdAt: p.createdAt, photo: p.photo ? photoHref(p.id) : undefined, pending: p.pending, isSample: p.isSample, hidden: Boolean(hidden[p.id]), reports: reports[p.id]?.count ?? 0, reasons: reports[p.id]?.reasons ?? [], votes: (seedVotes.get(p.id) ?? 0) + (votes[p.id]?.length ?? 0) });
    const replies = [...SEED_REPLIES.filter((r) => r.postId === p.id), ...(await storedReplies(p.id))];
    for (const r of replies)
      items.push({ id: r.id, postId: p.id, type: "reply", board: p.board, title: `Re: ${p.title}`, text: r.text, author: r.authorName, createdAt: r.createdAt, pending: r.pending, isSample: r.isSample, isTari: r.isTari, hidden: Boolean(hidden[r.id]), reports: reports[r.id]?.count ?? 0, reasons: reports[r.id]?.reasons ?? [], votes: (seedVotes.get(r.id) ?? 0) + (votes[r.id]?.length ?? 0) });
  }
  return items.sort((a, b) => b.reports - a.reports || b.createdAt.localeCompare(a.createdAt));
}

/** For /api/files/forum: the stored photo URL, only if this viewer may see the post (admins see hidden ones). */
export async function photoFor(postId: string, viewer: { admin: boolean }) {
  const p = await db.hget<StoredPost>("forum:posts", postId);
  if (!p?.photo) return null;
  if (!viewer.admin && (p.pending || (await db.hget<boolean>("hidden", postId)))) return null;
  return { url: p.photo, name: `${p.topic ?? "photo"}` };
}
