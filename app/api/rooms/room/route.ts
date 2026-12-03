import { str } from "@/lib/apiInput";
import { BLOB_ACCESS, filesConfigured } from "@/lib/files";
import { userFromHeaders } from "@/lib/identity";
import { roomState, syncTimetable } from "@/lib/rooms";

export async function GET(req: Request) {
  const user = userFromHeaders(req);
  if (!user) return Response.json({ error: "Sign in (demo) first." }, { status: 401 });
  const url = new URL(req.url);
  const s = await roomState(user, str(url.searchParams.get("code"), 6).toUpperCase(), Math.max(0, Number(url.searchParams.get("since")) || 0));
  if (!s) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json({ ...s, filesOn: filesConfigured(), fileAccess: BLOB_ACCESS }, { headers: { "cache-control": "no-store" } });
}

/** Sync my timetable (My Courses) into the room. */
export async function POST(req: Request) {
  const user = userFromHeaders(req);
  if (!user) return Response.json({ error: "Sign in (demo) first." }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  await syncTimetable(user, str(b.code, 6).toUpperCase(), b.classes);
  return Response.json({ ok: true });
}
