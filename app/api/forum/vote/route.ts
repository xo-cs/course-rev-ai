import { str } from "@/lib/apiInput";
import { sharedRateLimit } from "@/lib/db";
import { vote } from "@/lib/forum";
import { userFromHeaders } from "@/lib/identity";

export async function POST(req: Request) {
  const user = userFromHeaders(req);
  if (!user) return Response.json({ error: "Sign in (demo) with your name to upvote." }, { status: 401 });
  if (!(await sharedRateLimit(`forum:vote:${user.key}`, 60, 600))) return Response.json({ error: "Too many votes. Try again soon." }, { status: 429 });
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const r = await vote(user, str(body.targetId, 80), str(body.postId, 80), Boolean(body.on));
  return Response.json(r, { status: r.ok ? 200 : 400 });
}
