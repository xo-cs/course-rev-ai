// Project rooms: my rooms (GET) or create one (POST). Identity = demo sign-in name.
import { str } from "@/lib/apiInput";
import { sharedRateLimit } from "@/lib/db";
import { SAMPLE_TEAMMATES, type FreeSlot, type Teammate } from "@/lib/groupSchedule";
import { userFromHeaders } from "@/lib/identity";
import { createRoom, myRooms } from "@/lib/rooms";

export async function GET(req: Request) {
  const user = userFromHeaders(req);
  if (!user) return Response.json({ rooms: [] });
  return Response.json({ rooms: await myRooms(user) }, { headers: { "cache-control": "no-store" } });
}

export async function POST(req: Request) {
  const user = userFromHeaders(req);
  if (!user) return Response.json({ error: "Sign in (demo) with your name first." }, { status: 401 });
  if (!(await sharedRateLimit(`rooms:create:${user.key}`, 5, 3600))) return Response.json({ error: "Too many new rooms. Try again later." }, { status: 429 });
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  // Sample teammates from the scheduler come from our own list (by name), never from the client.
  const names = new Set((Array.isArray(b.samples) ? b.samples : []).map((n) => String(n)));
  const samples: Teammate[] = SAMPLE_TEAMMATES.filter((t) => names.has(t.name));
  const s = b.slot as FreeSlot | undefined;
  const slot = s && /^(Mon|Tue|Wed|Thu|Fri)$/.test(String(s.day)) && /^\d{2}:\d{2}$/.test(String(s.start)) && /^\d{2}:\d{2}$/.test(String(s.end)) ? { day: s.day, start: s.start, end: s.end, minutes: Number(s.minutes) || 60 } : undefined;
  const r = await createRoom(user, { name: str(b.name, 80), course: str(b.course, 100), endDate: str(b.endDate, 10), classes: b.classes, samples, slot });
  if (!r.ok) return Response.json({ error: r.error }, { status: 400 });
  return Response.json({ room: r.room });
}
