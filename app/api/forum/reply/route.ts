import { str } from "@/lib/apiInput";
import { sharedRateLimit } from "@/lib/db";
import { createReply } from "@/lib/forum";
import { userFromHeaders } from "@/lib/identity";
import { pointsOf } from "@/lib/points";

export const maxDuration = 30;

export async function POST(req: Request) {
  const user = userFromHeaders(req);
  if (!user) return Response.json({ error: "Sign in (demo) with your name to reply." }, { status: 401 });
  if (!(await sharedRateLimit(`forum:reply:${user.key}`, 15, 600))) return Response.json({ error: "You're replying very fast. Try again in a few minutes." }, { status: 429 });
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const r = await createReply(user, str(body.postId, 80), str(body.text, 2000));
  if (!r.ok) return Response.json({ error: r.error, suggestion: r.suggestion }, { status: r.status });
  return Response.json({ reply: r.value, awarded: r.awarded, points: (await pointsOf(user.key)).total });
}
