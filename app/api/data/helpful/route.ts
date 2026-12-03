import { str } from "@/lib/apiInput";
import { db } from "@/lib/db";
import { userFromHeaders } from "@/lib/identity";
import { toggleHelpful } from "@/lib/sharedReviews";

export async function POST(req: Request) {
  if (!db.shared) return Response.json({ shared: false }, { status: 503 });
  const user = userFromHeaders(req);
  if (!user) return Response.json({ error: "Sign in (demo) to vote." }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const id = str(body.reviewId, 80);
  if (!id) return Response.json({ error: "Missing reviewId" }, { status: 400 });
  return Response.json(await toggleHelpful(user, id, Boolean(body.on)));
}
