// Admin: every forum post and reply (real names), with reports and hidden flags.
import { cookies } from "next/headers";
import { ADMIN_COOKIE, isAdminToken } from "@/lib/adminAuth";
import { adminForum } from "@/lib/forum";

export async function GET() {
  if (!isAdminToken((await cookies()).get(ADMIN_COOKIE)?.value)) return Response.json({ error: "Not signed in" }, { status: 401 });
  return Response.json({ items: await adminForum() }, { headers: { "cache-control": "no-store" } });
}
