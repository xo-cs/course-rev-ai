// Admin: full shared data (real names of anonymous reviewers, reports, hidden flags).
import { cookies } from "next/headers";
import { ADMIN_COOKIE, isAdminToken } from "@/lib/adminAuth";
import { db } from "@/lib/db";
import { allReviews, hiddenIds } from "@/lib/sharedReviews";

export async function GET() {
  if (!isAdminToken((await cookies()).get(ADMIN_COOKIE)?.value)) return Response.json({ error: "Not signed in" }, { status: 401 });
  if (!db.shared) return Response.json({ shared: false });
  const [reviews, hidden, reports] = await Promise.all([allReviews(), hiddenIds(), db.hgetall<{ count: number; reasons: string[]; kind: string }>("reports")]);
  return Response.json({ shared: true, reviews, hidden: Object.keys(hidden), reports }, { headers: { "cache-control": "no-store" } });
}
