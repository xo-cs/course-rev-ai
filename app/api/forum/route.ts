// Campus forum: list a board (GET) or create a post (POST). Everything is AI-moderated before it shows.
import { str } from "@/lib/apiInput";
import { db, sharedRateLimit } from "@/lib/db";
import { BLOB_ACCESS, filesConfigured } from "@/lib/files";
import { createPost, listBoard } from "@/lib/forum";
import { boardOf } from "@/lib/forumTypes";
import { userFromHeaders } from "@/lib/identity";
import { pointsOf } from "@/lib/points";

export const maxDuration = 30;

export async function GET(req: Request) {
  const url = new URL(req.url);
  const b = url.searchParams.get("board") ?? "all";
  const board = b === "all" ? "all" : boardOf(b)?.id;
  if (!board) return Response.json({ error: "Unknown board" }, { status: 400 });
  const posts = await listBoard(board, userFromHeaders(req), str(url.searchParams.get("q"), 80));
  return Response.json({ posts, files: filesConfigured(), fileAccess: BLOB_ACCESS, shared: db.shared }, { headers: { "cache-control": "no-store" } });
}

export async function POST(req: Request) {
  const user = userFromHeaders(req);
  if (!user) return Response.json({ error: "Sign in (demo) with your name to post." }, { status: 401 });
  if (!(await sharedRateLimit(`forum:post:${user.key}`, 5, 600)) || !(await sharedRateLimit(`forum:postday:${user.key}`, 25, 86_400)))
    return Response.json({ error: "You're posting very fast. Take a short break and try again in a few minutes." }, { status: 429 });
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const r = await createPost(user, {
    board: str(body.board, 10),
    title: str(body.title, 200),
    text: str(body.text, 3000),
    tags: Array.isArray(body.tags) ? body.tags.map((t) => str(t, 30)).slice(0, 8) : [],
    topic: str(body.topic, 100),
    rating: Number(body.rating),
    photo: str(body.photo, 500) || undefined,
  });
  if (!r.ok) return Response.json({ error: r.error, suggestion: r.suggestion }, { status: r.status });
  return Response.json({ post: r.value, awarded: r.awarded, points: (await pointsOf(user.key)).total });
}
