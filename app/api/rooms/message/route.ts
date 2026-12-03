import { str } from "@/lib/apiInput";
import { sharedRateLimit } from "@/lib/db";
import { userFromHeaders } from "@/lib/identity";
import { postMessage } from "@/lib/rooms";

export const maxDuration = 30;

export async function POST(req: Request) {
  const user = userFromHeaders(req);
  if (!user) return Response.json({ error: "Sign in (demo) first." }, { status: 401 });
  if (!(await sharedRateLimit(`rooms:msg:${user.key}`, 30, 300))) return Response.json({ error: "You're sending very fast. Slow down a little." }, { status: 429 });
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const r = await postMessage(user, str(b.code, 6).toUpperCase(), str(b.text, 1200));
  if (!r.ok) return Response.json({ error: r.error, suggestion: "suggestion" in r ? r.suggestion : undefined }, { status: r.status });
  return Response.json({ message: r.message });
}
