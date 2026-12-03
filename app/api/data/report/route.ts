import { str } from "@/lib/apiInput";
import { db, sharedRateLimit } from "@/lib/db";
import { userFromHeaders } from "@/lib/identity";
import { report } from "@/lib/sharedReviews";

export async function POST(req: Request) {
  if (!db.shared) return Response.json({ shared: false }, { status: 503 });
  const user = userFromHeaders(req) ?? { name: "anonymous", key: `anon:${req.headers.get("x-crai-uid") ?? "x"}`, browserId: "" };
  if (!(await sharedRateLimit(`report:${user.key}`, 30, 600))) return Response.json({ error: "Too many reports." }, { status: 429 });
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const id = str(body.targetId, 120);
  if (!id) return Response.json({ error: "Missing targetId" }, { status: 400 });
  return Response.json({ ok: await report(user, id, str(body.reason, 60) || "Other", str(body.kind, 20) || "review") });
}
