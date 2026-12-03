// The demo person's points (and Tari look, see /api/data/look).
import { db } from "@/lib/db";
import { userFromHeaders } from "@/lib/identity";
import { pointsOf } from "@/lib/points";

export async function GET(req: Request) {
  if (!db.shared) return Response.json({ shared: false });
  const user = userFromHeaders(req);
  if (!user) return Response.json({ shared: true, points: null, look: null });
  const [points, look] = await Promise.all([pointsOf(user.key), db.get(`look:${user.key}`)]);
  return Response.json({ shared: true, points, look }, { headers: { "cache-control": "no-store" } });
}
