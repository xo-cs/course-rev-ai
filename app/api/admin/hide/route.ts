import { cookies } from "next/headers";
import { ADMIN_COOKIE, isAdminToken } from "@/lib/adminAuth";
import { str } from "@/lib/apiInput";
import { db } from "@/lib/db";
import { setHidden } from "@/lib/sharedReviews";

export async function POST(req: Request) {
  if (!isAdminToken((await cookies()).get(ADMIN_COOKIE)?.value)) return Response.json({ error: "Not signed in" }, { status: 401 });
  if (!db.shared) return Response.json({ shared: false }, { status: 503 });
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const id = str(body.targetId, 120);
  if (!id) return Response.json({ error: "Missing targetId" }, { status: 400 });
  await setHidden(id, Boolean(body.hidden));
  return Response.json({ ok: true });
}
