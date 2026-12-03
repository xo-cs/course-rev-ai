// Project rooms (server only): invite codes, members' timetables, moderated chat, files, archiving.
// A room closes after its end date (or "End project"): read-only, files kept 7 more days, then deleted.
import "server-only";
import { db } from "./db";
import { deleteFiles, isOurBlobUrl, roomFileLink } from "./files";
import { slotReasons, type FreeSlot, type Teammate } from "./groupSchedule";
import type { DemoUser } from "./identity";
import { moderateImageUrl, moderateText } from "./moderation";
import { FILE_KEEP_DAYS, type Room, type RoomFile, type RoomMessage } from "./roomTypes";

type StoredMember = Room["members"][number] & { key?: string };
type StoredRoom = Omit<Room, "members"> & { members: StoredMember[]; ownerKey: string; tariUpTo?: number };
type StoredMessage = RoomMessage & { authorKey?: string };

const K = {
  room: (c: string) => `room:${c}`,
  msgs: (c: string) => `room:${c}:msgs`,
  files: (c: string) => `room:${c}:files`,
  mine: (key: string) => `rooms:of:${key}`,
  all: "rooms:all",
};
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const MAX_MEMBERS = 8;

/** Today in Korea (YYYY-MM-DD): rooms close after their end date there. */
export const todayKst = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);

function newCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return [...bytes].map((b) => ALPHABET[b % ALPHABET.length]).join("");
}

const cleanClasses = (v: unknown): Teammate["classes"] =>
  (Array.isArray(v) ? v : []).slice(0, 15).map((c) => {
    const x = (c ?? {}) as Record<string, unknown>;
    const slots = (Array.isArray(x.slots) ? x.slots : [])
      .slice(0, 6)
      .map((s) => (s ?? {}) as Record<string, unknown>)
      .filter((s) => /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)$/.test(String(s.day)) && /^\d{2}:\d{2}$/.test(String(s.start)) && /^\d{2}:\d{2}$/.test(String(s.end)))
      .map((s) => ({ day: s.day as Teammate["classes"][number]["slots"][number]["day"], start: String(s.start), end: String(s.end) }));
    return { courseId: String(x.courseId ?? "").slice(0, 120), name: String(x.name ?? "").slice(0, 120), section: String(x.section ?? "").slice(0, 10), room: x.room ? String(x.room).slice(0, 20) : undefined, slots };
  });

/** Public view: no member keys. */
function view(r: StoredRoom): Room {
  const { ownerKey, tariUpTo, members, ...rest } = r;
  void ownerKey;
  void tariUpTo;
  return {
    ...rest,
    members: members.map(({ key, ...m }) => {
      void key;
      return m;
    }),
  };
}

/** Loads a room and applies the lifecycle: archive after the end date; delete files 7 days later. */
async function load(code: string): Promise<StoredRoom | null> {
  const r = await db.get<StoredRoom>(K.room(code));
  if (!r) return null;
  let changed = false;
  if (r.status === "active" && r.endDate < todayKst()) {
    await archiveFields(r, "The project ended (end date passed). The room is now read-only.");
    changed = true;
  }
  if (r.status === "archived" && !r.filesDeleted && r.filesDeleteAt && r.filesDeleteAt <= new Date().toISOString()) {
    const files = await db.lrange<RoomFile>(K.files(code));
    await deleteFiles(files.map((f) => f.url));
    r.filesDeleted = true;
    changed = true;
  }
  if (changed) await db.set(K.room(code), r);
  return r;
}

async function archiveFields(r: StoredRoom, note: string) {
  r.status = "archived";
  r.archivedAt = new Date().toISOString();
  r.filesDeleteAt = new Date(Date.now() + FILE_KEEP_DAYS * 86_400_000).toISOString();
  await db.rpush(K.msgs(r.code), { id: `m${Date.now().toString(36)}`, at: r.archivedAt, authorName: "Tari", text: note, system: true } satisfies StoredMessage);
}

const isMember = (r: StoredRoom, user: DemoUser) => r.members.some((m) => m.key === user.key);

export async function createRoom(user: DemoUser, input: { name: string; course: string; endDate: string; classes: unknown; samples: Teammate[]; slot?: FreeSlot }) {
  const name = input.name.trim().slice(0, 60);
  if (name.length < 2) return { ok: false as const, error: "Give the room a name." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.endDate) || input.endDate < todayKst()) return { ok: false as const, error: "Pick an end date from today on." };
  let code = newCode();
  for (let i = 0; i < 5 && (await db.get(K.room(code))); i++) code = newCode();
  const now = new Date().toISOString();
  const me: StoredMember = { key: user.key, name: user.name, classes: cleanClasses(input.classes), joinedAt: now };
  const samples: StoredMember[] = input.samples.slice(0, 4).map((t) => ({ name: t.name.slice(0, 40), sample: true, classes: cleanClasses(t.classes), joinedAt: now }));
  const room: StoredRoom = { code, name, course: input.course.trim().slice(0, 80), endDate: input.endDate, createdAt: now, members: [me, ...samples], status: "active", ownerKey: user.key };
  if (input.slot) {
    const people = room.members.map(toTeammate);
    room.meeting = { slot: { ...input.slot, reasons: undefined }, reasons: slotReasons(input.slot, people), setBy: user.name, at: now };
  }
  await db.set(K.room(code), room);
  await db.sadd(K.mine(user.key), code);
  await db.sadd(K.all, code);
  await db.rpush(K.msgs(code), {
    id: `m${Date.now().toString(36)}`,
    at: now,
    authorName: "Tari",
    system: true,
    text: `Room created. Share the invite code ${code} with your team. Mention @Tari to find another meeting time.`,
  } satisfies StoredMessage);
  return { ok: true as const, room: view(room) };
}

export const toTeammate = (m: Room["members"][number]): Teammate => ({ name: m.name, sample: m.sample, classes: m.classes });

export async function joinRoom(user: DemoUser, code: string, classes: unknown) {
  const r = await load(code);
  if (!r) return { ok: false as const, status: 404, error: "No room with that code. Check the 6 characters." };
  if (!isMember(r, user)) {
    if (r.status === "archived") return { ok: false as const, status: 403, error: "This project has ended, the room is archived." };
    if (r.members.filter((m) => !m.sample).length >= MAX_MEMBERS) return { ok: false as const, status: 403, error: "This room is full." };
    r.members.push({ key: user.key, name: user.name, classes: cleanClasses(classes), joinedAt: new Date().toISOString() });
    await db.set(K.room(code), r);
    await db.rpush(K.msgs(code), { id: `m${Date.now().toString(36)}`, at: new Date().toISOString(), authorName: "Tari", system: true, text: `${user.name} joined the room.` } satisfies StoredMessage);
  }
  await db.sadd(K.mine(user.key), code);
  return { ok: true as const, room: view(r) };
}

/** Keeps a member's timetable in sync with their My Courses (sent when they open the room). */
export async function syncTimetable(user: DemoUser, code: string, classes: unknown) {
  const r = await load(code);
  if (!r || !isMember(r, user) || r.status === "archived") return;
  const m = r.members.find((x) => x.key === user.key)!;
  const next = cleanClasses(classes);
  if (JSON.stringify(next) === JSON.stringify(m.classes)) return;
  m.classes = next;
  await db.set(K.room(code), r);
}

export async function myRooms(user: DemoUser) {
  const codes = await db.smembers(K.mine(user.key));
  const rooms = (await Promise.all(codes.map((c) => load(c)))).filter((r): r is StoredRoom => Boolean(r && isMember(r, user)));
  return rooms.map(view).sort((a, b) => (a.status === b.status ? b.createdAt.localeCompare(a.createdAt) : a.status === "active" ? -1 : 1));
}

/** Room + messages after index `since` (for polling) + files. Members only. */
export async function roomState(user: DemoUser, code: string, since = 0) {
  const r = await load(code);
  if (!r || !isMember(r, user)) return null;
  const [msgs, files] = await Promise.all([db.lrange<StoredMessage>(K.msgs(code), since, -1), db.lrange<RoomFile>(K.files(code))]);
  return {
    room: view(r),
    messages: msgs.map(({ authorKey, ...m }) => ({ ...m, mine: authorKey === user.key })),
    next: since + msgs.length,
    // Members get signed, per-user links to /api/files/room; the blob URL stays on the server.
    files: r.filesDeleted ? [] : files.map((f) => ({ ...f, url: roomFileLink(code, f.id, user.key) })),
  };
}

export async function postMessage(user: DemoUser, code: string, raw: string) {
  const r = await load(code);
  if (!r || !isMember(r, user)) return { ok: false as const, status: 404, error: "Room not found." };
  if (r.status === "archived") return { ok: false as const, status: 403, error: "This project has ended. The room is read-only." };
  const text = raw.trim().slice(0, 1000);
  if (!text) return { ok: false as const, status: 400, error: "Write a message first." };
  const v = await moderateText(text, "message");
  if (!v.allowed) return { ok: false as const, status: 422, error: v.reason || "Let's keep it friendly.", suggestion: v.suggestion };
  const m: StoredMessage = { id: `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, at: new Date().toISOString(), authorName: user.name, authorKey: user.key, text };
  await db.rpush(K.msgs(code), m);
  return { ok: true as const, message: { ...m, authorKey: undefined, mine: true } };
}

/** Claims the latest unanswered @Tari message (Tari answers each mention once). */
export async function claimTariMention(user: DemoUser, code: string) {
  const r = await load(code);
  if (!r || !isMember(r, user) || r.status === "archived") return null;
  const msgs = await db.lrange<StoredMessage>(K.msgs(code));
  const lock = `room:${code}:tari`;
  if (await db.get(lock)) return null;
  for (let i = msgs.length - 1; i > (r.tariUpTo ?? -1); i--) {
    const m = msgs[i];
    if (!m.isTari && !m.system && /(^|\s)@(tari|타리|тари)(?=$|[\s.,!?:;])/iu.test(m.text)) {
      await db.set(lock, 1, 90);
      r.tariUpTo = i;
      await db.set(K.room(code), r);
      return { room: r, message: m, recent: msgs.slice(-20) };
    }
  }
  return null;
}
export async function releaseTari(code: string) {
  await db.del(`room:${code}:tari`);
}

export async function postTari(code: string, m: Omit<RoomMessage, "id" | "at" | "authorName" | "isTari">) {
  const msg: StoredMessage = { id: `t${Date.now().toString(36)}`, at: new Date().toISOString(), authorName: "Tari", isTari: true, ...m };
  await db.rpush(K.msgs(code), msg);
  await releaseTari(code);
  return msg;
}

export async function setMeeting(user: DemoUser, code: string, slot: FreeSlot) {
  const r = await load(code);
  if (!r || !isMember(r, user) || r.status === "archived") return null;
  const people = r.members.map(toTeammate);
  r.meeting = { slot: { day: slot.day, start: slot.start, end: slot.end, minutes: slot.minutes }, reasons: slotReasons(slot, people), setBy: user.name, at: new Date().toISOString() };
  await db.set(K.room(code), r);
  await db.rpush(K.msgs(code), { id: `m${Date.now().toString(36)}`, at: r.meeting.at, authorName: "Tari", system: true, text: `${user.name} set the meeting: ${slot.day} ${slot.start}.` } satisfies StoredMessage);
  return view(r);
}

export async function addFile(user: DemoUser, code: string, f: { url: string; name: string; size: number; type: string }) {
  const r = await load(code);
  if (!r || !isMember(r, user)) return { ok: false as const, status: 404, error: "Room not found." };
  if (r.status === "archived") return { ok: false as const, status: 403, error: "This project has ended. No new files." };
  if (!isOurBlobUrl(f.url) || !new URL(f.url).pathname.startsWith(`/rooms/${code}/`)) return { ok: false as const, status: 400, error: "Invalid file." };
  if (f.type.startsWith("image/")) {
    const v = await moderateImageUrl(f.url);
    if (!v.allowed) {
      await deleteFiles([f.url]);
      return { ok: false as const, status: 422, error: v.reason || "This image can't be shared here.", suggestion: v.suggestion };
    }
  }
  const file: RoomFile = { id: `f${Date.now().toString(36)}`, url: f.url, name: f.name.slice(0, 100), size: Math.max(0, Math.min(f.size, 5 * 1024 * 1024)), type: f.type, byName: user.name, at: new Date().toISOString() };
  await db.rpush(K.files(code), file);
  await db.rpush(K.msgs(code), { id: `m${Date.now().toString(36)}f`, at: file.at, authorName: "Tari", system: true, text: `${user.name} shared ${file.name}.` } satisfies StoredMessage);
  return { ok: true as const, file: { ...file, url: roomFileLink(code, file.id, user.key) } };
}

export async function isRoomMember(user: DemoUser, code: string) {
  const r = await load(code);
  return Boolean(r && isMember(r, user) && r.status === "active");
}

/** For /api/files/room: the stored file, only for a current member and before the files are deleted. */
export async function roomFileFor(userKey: string, code: string, fileId: string) {
  const r = await load(code);
  if (!r || !r.members.some((m) => m.key === userKey) || r.filesDeleted) return null;
  const f = (await db.lrange<RoomFile>(K.files(code))).find((x) => x.id === fileId);
  return f ?? null;
}

export async function endProject(user: DemoUser, code: string) {
  const r = await load(code);
  if (!r || !isMember(r, user)) return null;
  if (r.status === "active") {
    await archiveFields(r, `${user.name} ended the project. The room is read-only; files can be downloaded for ${FILE_KEEP_DAYS} days.`);
    await db.set(K.room(code), r);
  }
  return view(r);
}

/** Daily sweep (cron): archive ended rooms and delete expired files even if nobody opens them. */
export async function sweepRooms() {
  const codes = await db.smembers(K.all);
  let n = 0;
  for (const c of codes) if (await load(c)) n++;
  return n;
}
