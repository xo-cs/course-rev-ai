import { str } from "@/lib/apiInput";
import type { FreeSlot } from "@/lib/groupSchedule";
import { userFromHeaders } from "@/lib/identity";
import { setMeeting } from "@/lib/rooms";

export async function POST(req: Request) {
  const user = userFromHeaders(req);
  if (!user) return Response.json({ error: "Sign in (demo) first." }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const s = (b.slot ?? {}) as FreeSlot;
  if (!/^(Mon|Tue|Wed|Thu|Fri)$/.test(String(s.day)) || !/^\d{2}:\d{2}$/.test(String(s.start)) || !/^\d{2}:\d{2}$/.test(String(s.end))) return Response.json({ error: "Invalid slot" }, { status: 400 });
  const room = await setMeeting(user, str(b.code, 6).toUpperCase(), { day: s.day, start: s.start, end: s.end, minutes: Number(s.minutes) || 60 });
  if (!room) return Response.json({ error: "Room not found or archived." }, { status: 404 });
  return Response.json({ room });
}
