"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { AgentTrace } from "@/components/broddy/AgentTrace";
import { BlockedNote } from "@/components/forum/bits";
import { useShell } from "@/components/shell/ShellContext";
import { Tari } from "@/components/tari/Tari";
import { IconChevronLeft } from "@/components/ui/Icons";
import { readNdjson, uploadFile } from "@/lib/forumClient";
import { meetingIcs, type FreeSlot } from "@/lib/groupSchedule";
import { profileStore } from "@/lib/profileStore";
import { myClasses } from "@/lib/roomsClient";
import { FILE_KEEP_DAYS, ROOM_TARI, type Room, type RoomFile, type RoomMessage } from "@/lib/roomTypes";
import { api, identityHeaders } from "@/lib/shared";
import { reactTari } from "@/lib/tariReaction";
import { showToast } from "@/lib/toast";
import type { TraceStep } from "@/lib/trace";

const DAY = { Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday", Sat: "Saturday", Sun: "Sunday" } as const;
const clock = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const kb = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const fmtDate = (iso?: string) => (iso ? new Date(iso).toLocaleDateString([], { month: "short", day: "numeric" }) : "");

function downloadIcs(slot: FreeSlot, people: string[], name: string) {
  const blob = new Blob([meetingIcs(slot, people)], { type: "text/calendar" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${name.replace(/[^\p{L}\p{N}]+/gu, "-").toLowerCase() || "team"}-meeting.ics`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function ProjectRoom({ code }: { code: string }) {
  const { openProfile } = useShell();
  const signedIn = Boolean(profileStore.useValue().name?.trim());
  const [room, setRoom] = useState<Room | null | "missing">(null);
  const [messages, setMessages] = useState<RoomMessage[]>([]);
  const [files, setFiles] = useState<RoomFile[]>([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [blocked, setBlocked] = useState<{ reason: string; suggestion?: string } | null>(null);
  const [tariLive, setTariLive] = useState<TraceStep[] | null>(null);
  const [uploading, setUploading] = useState(false);
  const [fileAccess, setFileAccess] = useState<{ on: boolean; access: "public" | "private" }>({ on: false, access: "public" });
  const next = useRef(0);
  const synced = useRef(false);
  const listRef = useRef<HTMLDivElement>(null);
  const asking = useRef(false);

  const poll = useCallback(async () => {
    const { ok, status, data } = await api<{ room: Room; messages: RoomMessage[]; next: number; files: RoomFile[]; filesOn: boolean; fileAccess: "public" | "private" }>(`/api/rooms/room?code=${code}&since=${next.current}`);
    if (!ok) {
      if (status === 404 || status === 401) setRoom("missing");
      return;
    }
    setRoom(data.room);
    setFiles(data.files);
    setFileAccess((f) => (f.on === data.filesOn && f.access === data.fileAccess ? f : { on: data.filesOn, access: data.fileAccess }));
    if (data.messages.length) {
      setMessages((m) => [...m, ...data.messages.filter((x) => !m.some((y) => y.id === x.id))]);
      requestAnimationFrame(() => listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" }));
    }
    next.current = data.next;
    if (!synced.current && data.room.status === "active") {
      synced.current = true; // share my current timetable with the room
      void api("/api/rooms/room", { body: { code, classes: myClasses() } });
    }
  }, [code]);

  // Chat polling every 2.5 s (slower when the tab is hidden).
  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      if (stop) return;
      await poll();
      timer = setTimeout(tick, document.visibilityState === "hidden" ? 15_000 : 2500);
    };
    timer = setTimeout(tick, 0);
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [poll, signedIn]);

  const askTari = useCallback(async () => {
    if (asking.current) return;
    asking.current = true;
    setTariLive([]);
    reactTari("thinking", 60_000);
    try {
      const res = await fetch("/api/rooms/tari", { method: "POST", headers: { ...identityHeaders(), "content-type": "application/json" }, body: JSON.stringify({ code }) });
      if (res.ok)
        await readNdjson<{ t: string; step?: TraceStep; message?: RoomMessage; text?: string }>(res, (e) => {
          if (e.t === "step" && e.step)
            setTariLive((s) => {
              const list = [...(s ?? [])];
              const i = list.findIndex((x) => x.id === e.step!.id);
              if (i >= 0) list[i] = e.step!;
              else list.push(e.step!);
              return list;
            });
          if (e.t === "message") reactTari(e.message?.slots?.length ? "happy" : "idle", 3000);
          if (e.t === "error") {
            reactTari("worried", 3000);
            showToast(e.text ?? "Tari couldn't answer.");
          }
        });
    } finally {
      setTariLive(null);
      asking.current = false;
      void poll();
    }
  }, [code, poll]);

  if (room === null) return <div className="mx-auto mt-10 h-72 max-w-5xl animate-pulse rounded-2xl bg-neutral-100" />;
  if (room === "missing")
    return (
      <div className="mx-auto max-w-xl px-6 pt-24 text-center">
        <h1 className="text-2xl font-bold">Room not found</h1>
        <p className="mt-2 text-neutral-600">{signedIn ? "Join it with the invite code first." : "Sign in (demo) with the name you used in this room."}</p>
        <Link href="/projects" className="mt-6 inline-block rounded-full bg-black px-5 py-2.5 text-sm font-medium text-white">
          Back to Projects
        </Link>
      </div>
    );

  const archived = room.status === "archived";
  const people = room.members.map((m) => m.name);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const t = text.trim();
    if (!t || sending) return;
    if (!signedIn) {
      openProfile();
      return;
    }
    setSending(true);
    setBlocked(null);
    const { ok, status, data } = await api<{ message?: RoomMessage; error?: string; suggestion?: string }>("/api/rooms/message", { body: { code, text: t } });
    setSending(false);
    if (!ok || !data.message) {
      if (status === 422) setBlocked({ reason: data.error ?? "", suggestion: data.suggestion });
      else showToast(data.error ?? "Couldn't send.");
      return;
    }
    setText("");
    await poll();
    if (ROOM_TARI.test(t)) void askTari();
  }

  async function setMeeting(slot: FreeSlot) {
    const { ok, data } = await api<{ room?: Room }>("/api/rooms/meeting", { body: { code, slot } });
    if (ok && data.room) {
      setRoom(data.room);
      reactTari("celebrating", 3000);
      showToast(`Team meeting set: ${DAY[slot.day]} ${slot.start}.`);
      void poll();
    }
  }

  async function pickFile(f: File | undefined) {
    if (!f) return;
    setUploading(true);
    try {
      const url = await uploadFile(`rooms/${code}`, f, { access: fileAccess.access });
      const { ok, data } = await api<{ file?: RoomFile; error?: string }>("/api/rooms/file", { body: { code, url, name: f.name, size: f.size, type: f.type } });
      if (!ok) showToast(data.error ?? "Couldn't share the file.");
      else void poll();
    } catch (e) {
      showToast((e as Error).message || "Upload failed.");
    }
    setUploading(false);
  }

  async function endProject() {
    if (!window.confirm(`End "${(room as Room).name}"? The room becomes read-only and files are deleted after ${FILE_KEEP_DAYS} days.`)) return;
    const { ok, data } = await api<{ room?: Room }>("/api/rooms/end", { body: { code } });
    if (ok && data.room) {
      setRoom(data.room);
      void poll();
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 pb-24 pt-6 sm:px-8 sm:pt-8">
      <Link href="/projects" className="inline-flex h-9 items-center gap-1 text-sm text-neutral-600 hover:text-black">
        <IconChevronLeft width={16} height={16} /> Projects
      </Link>
      <header className="mt-1 flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="flex flex-wrap items-center gap-2 text-3xl font-bold tracking-tight">
            {room.name}
            {archived && <span className="rounded-full border-2 border-black px-2.5 py-0.5 text-sm font-semibold">Archived</span>}
          </h1>
          <p className="mt-1 text-sm text-neutral-600">
            {room.course || "No course set"} · ends {room.endDate} · {room.members.map((m) => m.name).join(", ")}
          </p>
        </div>
        {!archived && (
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(room.code);
              showToast(`Invite code ${room.code} copied.`);
            }}
            className="h-11 rounded-full border border-black px-4 font-mono text-sm font-semibold tracking-widest hover:bg-neutral-100"
            title="Copy invite code"
          >
            {room.code}
          </button>
        )}
        {!archived && (
          <button type="button" onClick={() => void endProject()} className="h-11 rounded-full px-4 text-sm text-neutral-600 underline underline-offset-4 hover:text-black">
            End project
          </button>
        )}
      </header>
      {archived && (
        <p className="mt-3 rounded-xl bg-neutral-100 p-3 text-sm">
          This project ended{room.archivedAt ? ` on ${fmtDate(room.archivedAt)}` : ""}. The room is read-only.{" "}
          {room.filesDeleted ? "Its files have been deleted." : `Files can be downloaded until ${fmtDate(room.filesDeleteAt)}, then they are deleted.`}
        </p>
      )}

      <div className="mt-5 grid gap-4 lg:grid-cols-[1fr_320px]">
        {/* Chat */}
        <section className="flex h-[min(70dvh,640px)] flex-col rounded-2xl border border-neutral-200" aria-label="Team chat">
          <div ref={listRef} className="flex-1 space-y-2 overflow-y-auto p-4" aria-live="polite">
            {messages.map((m) =>
              m.system ? (
                <p key={m.id} className="text-center text-xs text-neutral-500">
                  {m.text}
                </p>
              ) : (
                <div key={m.id} className={`flex gap-2 ${m.mine ? "justify-end" : ""}`}>
                  {m.isTari && <Tari mood="happy" size={30} crop="face" className="mt-1 shrink-0" />}
                  <div className={`max-w-[85%] rounded-2xl px-3 py-2 text-[14px] ${m.mine ? "bg-black text-white" : m.isTari ? "border border-black bg-white" : "bg-neutral-100"}`}>
                    {!m.mine && <p className="text-xs font-semibold">{m.authorName}</p>}
                    {m.isTari && m.trace && (
                      <div className="mt-1">
                        <AgentTrace steps={m.trace} />
                      </div>
                    )}
                    <p className="whitespace-pre-wrap">{m.text}</p>
                    {m.slots?.map((s) => (
                      <div key={s.day + s.start} className="mt-2 rounded-xl border border-neutral-300 bg-white p-2.5 text-[13px] text-black">
                        <p className="font-semibold">
                          {DAY[s.day]} {s.start}–{s.end}
                        </p>
                        <ul className="mt-0.5 text-neutral-700">
                          {s.reasons?.map((r) => (
                            <li key={r}>· {r}</li>
                          ))}
                        </ul>
                        {!archived && (
                          <button type="button" onClick={() => void setMeeting(s)} className="mt-2 h-9 rounded-full bg-black px-3 text-xs font-semibold text-white">
                            Set as team meeting
                          </button>
                        )}
                      </div>
                    ))}
                    <p className={`mt-0.5 text-[10px] ${m.mine ? "text-neutral-300" : "text-neutral-500"}`}>{clock(m.at)}</p>
                  </div>
                </div>
              ),
            )}
            {tariLive && (
              <div className="flex gap-2">
                <Tari mood="thinking" size={30} crop="face" className="mt-1 shrink-0" />
                <div className="w-full max-w-[85%]">
                  <AgentTrace steps={tariLive} live />
                </div>
              </div>
            )}
          </div>
          {archived ? (
            <p className="border-t border-neutral-200 p-3 text-center text-sm text-neutral-500">Read-only: this project has ended.</p>
          ) : (
            <form onSubmit={send} className="space-y-2 border-t border-neutral-200 p-3">
              {blocked && <BlockedNote reason={blocked.reason} suggestion={blocked.suggestion} onUse={blocked.suggestion ? () => setText(blocked.suggestion!) : undefined} />}
              <div className="flex gap-2">
                <button type="button" onClick={() => setText((t) => (ROOM_TARI.test(t) ? t : `@Tari ${t || "find another meeting time"}`))} className="flex size-11 shrink-0 items-center justify-center rounded-full border border-black hover:bg-neutral-100" title="Ask @Tari" aria-label="Ask Tari">
                  <Tari mood="idle" size={26} crop="face" />
                </button>
                <input value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} placeholder="Message the team · @Tari find another meeting time" aria-label="Message" className="h-11 min-w-0 flex-1 rounded-full border border-neutral-300 px-4 text-[15px] outline-none focus:border-black" />
                <button type="submit" disabled={sending || !text.trim()} className="h-11 shrink-0 rounded-full bg-black px-4 text-sm font-semibold text-white disabled:opacity-50">
                  {sending ? "…" : "Send"}
                </button>
              </div>
            </form>
          )}
        </section>

        <aside className="space-y-4">
          {/* Meeting */}
          <section className="rounded-2xl border border-black p-4">
            <h2 className="font-bold">Team meeting</h2>
            {room.meeting ? (
              <>
                <p className="mt-1 text-lg font-semibold">
                  {DAY[room.meeting.slot.day]} {room.meeting.slot.start}
                </p>
                <p className="text-xs text-neutral-500">Free window until {room.meeting.slot.end} · set by {room.meeting.setBy}</p>
                <ul className="mt-2 space-y-0.5 text-sm text-neutral-700">
                  {room.meeting.reasons.map((r) => (
                    <li key={r}>· {r}</li>
                  ))}
                </ul>
                <button type="button" onClick={() => downloadIcs(room.meeting!.slot, people, room.name)} className="mt-3 h-10 w-full rounded-full border border-black text-sm font-semibold hover:bg-neutral-100">
                  Add to calendar (.ics)
                </button>
              </>
            ) : (
              <p className="mt-1 text-sm text-neutral-600">No meeting yet. Ask &ldquo;@Tari find a meeting time&rdquo; in the chat.</p>
            )}
            {!archived && (
              <button
                type="button"
                onClick={() => {
                  setText(`@Tari find ${room.meeting ? "another" : "a"} meeting time`);
                }}
                className="mt-2 h-10 w-full rounded-full text-sm font-semibold underline underline-offset-4"
              >
                Find {room.meeting ? "another" : "a"} time with Tari
              </button>
            )}
          </section>

          {/* Files */}
          <section className="rounded-2xl border border-neutral-200 p-4">
            <h2 className="font-bold">Files</h2>
            {room.filesDeleted ? (
              <p className="mt-1 text-sm text-neutral-600">Deleted {FILE_KEEP_DAYS} days after the project ended.</p>
            ) : (
              <ul className="mt-2 space-y-2">
                {files.length === 0 && <li className="text-sm text-neutral-500">No files yet.</li>}
                {files.map((f) => (
                  <li key={f.id} className="flex items-center gap-2 text-sm">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-neutral-300 text-[10px] font-bold uppercase">{f.type === "application/pdf" ? "PDF" : "IMG"}</span>
                    <div className="min-w-0 flex-1">
                      <a href={f.url} target="_blank" rel="noreferrer" download className="block truncate font-medium hover:underline">
                        {f.name}
                      </a>
                      <span className="text-xs text-neutral-500">
                        {kb(f.size)} · {f.byName}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {!archived &&
              (fileAccess.on ? (
                <label className="mt-3 flex h-10 cursor-pointer items-center justify-center rounded-full border border-dashed border-neutral-400 text-sm hover:border-black">
                  {uploading ? "Uploading…" : "Share an image or PDF (max 5MB)"}
                  <input type="file" accept="image/jpeg,image/png,image/webp,image/gif,application/pdf" className="sr-only" disabled={uploading} onChange={(e) => void pickFile(e.target.files?.[0])} />
                </label>
              ) : (
                <p className="mt-3 text-xs text-neutral-500">File sharing turns on when the Blob store is connected.</p>
              ))}
            {archived && !room.filesDeleted && <p className="mt-2 text-xs text-neutral-500">Download what you need before {fmtDate(room.filesDeleteAt)}.</p>}
          </section>
        </aside>
      </div>
    </div>
  );
}
