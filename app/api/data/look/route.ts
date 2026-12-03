// Save the person's Tari look. Items must be unlocked by their points (checked here, not in the browser).
import { db } from "@/lib/db";
import { userFromHeaders } from "@/lib/identity";
import { pointsOf } from "@/lib/points";
import { cleanLook } from "@/lib/tariAccessories";

export async function POST(req: Request) {
  if (!db.shared) return Response.json({ shared: false }, { status: 503 });
  const user = userFromHeaders(req);
  if (!user) return Response.json({ error: "Sign in (demo) first." }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const look = cleanLook(body.look, (await pointsOf(user.key)).total);
  await db.set(`look:${user.key}`, look);
  return Response.json({ look });
}
