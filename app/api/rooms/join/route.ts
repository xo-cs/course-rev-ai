import { str } from "@/lib/apiInput";
import { sharedRateLimit } from "@/lib/db";
import { userFromHeaders } from "@/lib/identity";
import { joinRoom } from "@/lib/rooms";

export async function POST(req: Request) {
  const user = userFromHeaders(req);
  if (!user) return Response.json({ error: "Sign in (demo) with your name first." }, { status: 401 });
  // Slows down guessing invite codes.
  if (!(await sharedRateLimit(`rooms:join:${user.key}`, 10, 600))) return Response.json({ error: "Too many tries. Wait a few minutes." }, { status: 429 });
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const r = await joinRoom(user, str(b.code, 6).toUpperCase(), b.classes);
  if (!r.ok) return Response.json({ error: r.error }, { status: r.status });
  return Response.json({ room: r.room });
}
