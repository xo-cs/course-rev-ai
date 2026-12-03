// Shared course reviews. When Redis isn't connected, GET says shared:false and browsers keep localStorage.
import { str } from "@/lib/apiInput";
import { db, sharedRateLimit } from "@/lib/db";
import { userFromHeaders } from "@/lib/identity";
import { pointsOf } from "@/lib/points";
import { reviewsForStudent, saveReview } from "@/lib/sharedReviews";

export const maxDuration = 30;

export async function GET(req: Request) {
  if (!db.shared) return Response.json({ shared: false });
  return Response.json({ shared: true, ...(await reviewsForStudent(userFromHeaders(req))) }, { headers: { "cache-control": "no-store" } });
}

export async function POST(req: Request) {
  if (!db.shared) return Response.json({ shared: false }, { status: 503 });
  const user = userFromHeaders(req);
  if (!user) return Response.json({ error: "Sign in (demo) with your name to post a review." }, { status: 401 });
  if (!(await sharedRateLimit(`review:${user.key}`, 10, 600))) return Response.json({ error: "You're posting very fast. Try again in a few minutes." }, { status: 429 });
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const r = await saveReview(user, body.review, str(body.ticket, 2000));
  if (!r.ok) return Response.json({ error: r.reason, suggestion: r.suggestion }, { status: r.status });
  return Response.json({ ...r, points: (await pointsOf(user.key)).total });
}
