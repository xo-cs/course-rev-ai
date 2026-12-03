import { str } from "@/lib/apiInput";
import { setSolved } from "@/lib/forum";
import { userFromHeaders } from "@/lib/identity";

export async function POST(req: Request) {
  const user = userFromHeaders(req);
  if (!user) return Response.json({ error: "Sign in (demo) first." }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const ok = await setSolved(user, str(body.postId, 80), Boolean(body.solved), str(body.replyId, 80) || undefined);
  return Response.json({ ok }, { status: ok ? 200 : 403 });
}
