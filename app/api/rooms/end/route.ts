import { str } from "@/lib/apiInput";
import { userFromHeaders } from "@/lib/identity";
import { endProject } from "@/lib/rooms";

export async function POST(req: Request) {
  const user = userFromHeaders(req);
  if (!user) return Response.json({ error: "Sign in (demo) first." }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const room = await endProject(user, str(b.code, 6).toUpperCase());
  if (!room) return Response.json({ error: "Room not found." }, { status: 404 });
  return Response.json({ room });
}
