"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useShell } from "@/components/shell/ShellContext";
import { LiveTari } from "@/components/tari/LiveTari";
import { myCoursesStore } from "@/lib/myCoursesStore";
import { profileStore } from "@/lib/profileStore";
import { myClasses, roomDraft } from "@/lib/roomsClient";
import type { Room } from "@/lib/roomTypes";
import { api } from "@/lib/shared";
import { reactTari } from "@/lib/tariReaction";
import { showToast } from "@/lib/toast";

const DAY = { Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday", Sat: "Saturday", Sun: "Sunday" } as const;
const inWeeks = (w: number) => new Date(Date.now() + w * 7 * 86_400_000 + 9 * 3600_000).toISOString().slice(0, 10);

export function ProjectsHome() {
  const router = useRouter();
  const { openProfile } = useShell();
  const signedIn = Boolean(profileStore.useValue().name?.trim());
  const draft = roomDraft.useValue();
  const courses = myCoursesStore.useAll();
  const [rooms, setRooms] = useState<Room[] | null>(null);
  const [name, setName] = useState("");
  const [course, setCourse] = useState("");
  const [endDate, setEndDate] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const { ok, data } = await api<{ rooms: Room[] }>("/api/rooms");
    setRooms(ok ? data.rooms : []);
  }, []);
  useEffect(() => {
    const t = setTimeout(() => {
      setEndDate((d) => d || inWeeks(4)); // default: four weeks from today (set after load, not during prerender)
      void load();
    }, 0);
    return () => clearTimeout(t);
  }, [load, signedIn]);

  const needSignIn = () => {
    showToast("Sign in (demo) with your name first: it's your name in the room.");
    openProfile();
  };

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!signedIn) return needSignIn();
    setError("");
    setBusy(true);
    const { ok, data } = await api<{ room?: Room; error?: string }>("/api/rooms", {
      body: { name, course, endDate, classes: myClasses(), samples: draft?.team.filter((t) => t.sample).map((t) => t.name) ?? [], slot: draft?.slot },
    });
    setBusy(false);
    if (!ok || !data.room) return setError(data.error ?? "Couldn't create the room.");
    roomDraft.set(null);
    reactTari("celebrating", 3000);
    router.push(`/projects/${data.room.code}`);
  }

  async function join(e: React.FormEvent) {
    e.preventDefault();
    if (!signedIn) return needSignIn();
    setError("");
    const c = code.trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(c)) return setError("Invite codes have 6 letters and numbers.");
    setBusy(true);
    const { ok, data } = await api<{ room?: Room; error?: string }>("/api/rooms/join", { body: { code: c, classes: myClasses() } });
    setBusy(false);
    if (!ok || !data.room) return setError(data.error ?? "Couldn't join.");
    router.push(`/projects/${data.room.code}`);
  }

  const field = "h-11 w-full rounded-xl border border-neutral-300 px-3 text-[15px] outline-none focus:border-black";
  return (
    <div className="mx-auto max-w-4xl px-4 pb-20 pt-6 sm:px-8 sm:pt-10">
      <header className="flex items-start gap-4">
        <LiveTari size={64} crop="face" className="hidden shrink-0 sm:block" />
        <div>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Projects</h1>
          <p className="mt-2 text-[15px] text-neutral-600">A room per group project: chat, files, and a meeting time that fits everyone&apos;s timetable. Mention @Tari in the chat for help.</p>
        </div>
      </header>

      <section className="mt-6 grid gap-4 md:grid-cols-[1.4fr_1fr]">
        <form onSubmit={create} className="space-y-3 rounded-2xl border border-black p-4">
          <h2 className="text-lg font-bold">Open a project room</h2>
          {draft && (
            <div className="rounded-xl bg-neutral-100 p-3 text-sm">
              <p className="font-semibold">
                Meeting from Tari: {DAY[draft.slot.day]} {draft.slot.start}–{draft.slot.end}
              </p>
              <ul className="mt-1 space-y-0.5 text-neutral-700">
                {(draft.slot.reasons ?? []).map((r) => (
                  <li key={r}>· {r}</li>
                ))}
              </ul>
              {draft.team.some((t) => t.sample) && <p className="mt-1 text-xs text-neutral-500">Sample teammates ({draft.team.filter((t) => t.sample).map((t) => t.name.replace(" (sample)", "")).join(", ")}) join as samples so Tari can plan with their timetables.</p>}
              <button type="button" onClick={() => roomDraft.set(null)} className="mt-1 text-xs underline underline-offset-4">
                Start without it
              </button>
            </div>
          )}
          <label className="block">
            <span className="mb-1 block text-sm font-semibold">Room name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="e.g. Vision project team" className={field} />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-semibold">Course</span>
            <input value={course} onChange={(e) => setCourse(e.target.value)} list="my-course-names" maxLength={80} placeholder="Pick from My Courses or type" className={field} />
            <datalist id="my-course-names">
              {courses.map((c) => (
                <option key={c.courseId} value={c.name} />
              ))}
            </datalist>
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-semibold">Project ends on</span>
            <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className={field} />
            <span className="mt-1 block text-xs text-neutral-500">After this day the room becomes read-only. Files stay downloadable for 7 days, then they are deleted.</span>
          </label>
          <button type="submit" disabled={busy} className="h-11 w-full rounded-full bg-black text-sm font-semibold text-white disabled:opacity-50">
            Create room
          </button>
        </form>

        <form onSubmit={join} className="space-y-3 self-start rounded-2xl border border-neutral-300 p-4">
          <h2 className="text-lg font-bold">Join with a code</h2>
          <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={6} placeholder="ABC234" aria-label="Invite code" className={`${field} text-center font-mono text-xl tracking-[0.3em]`} />
          <button type="submit" disabled={busy} className="h-11 w-full rounded-full border border-black text-sm font-semibold hover:bg-neutral-100 disabled:opacity-50">
            Join room
          </button>
          <p className="text-xs text-neutral-500">Your demo sign-in name is your name in the room. Your My Courses timetable is shared with the room so Tari can find meeting times.</p>
        </form>
      </section>
      {error && (
        <p role="alert" className="mt-3 text-sm font-semibold">
          {error}
        </p>
      )}

      <h2 className="mt-10 text-lg font-bold">My rooms</h2>
      <ul className="mt-3 grid gap-3 sm:grid-cols-2">
        {rooms === null && [0, 1].map((i) => <li key={i} className="h-24 animate-pulse rounded-2xl bg-neutral-100" />)}
        {rooms?.length === 0 && <li className="rounded-2xl border border-dashed border-neutral-300 p-6 text-sm text-neutral-600 sm:col-span-2">{signedIn ? "No rooms yet. Create one or join with a code." : "Sign in (demo) to see your rooms."}</li>}
        {rooms?.map((r) => (
          <li key={r.code}>
            <Link href={`/projects/${r.code}`} className={`block rounded-2xl border p-4 transition-colors hover:border-black ${r.status === "archived" ? "border-dashed border-neutral-300 text-neutral-500" : "border-neutral-200"}`}>
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate font-semibold text-black">{r.name}</span>
                {r.status === "archived" ? <span className="rounded-full border border-neutral-400 px-2 py-0.5 text-[11px] font-semibold">Archived</span> : <span className="font-mono text-xs">{r.code}</span>}
              </div>
              <p className="mt-1 text-sm">{r.course || "No course set"}</p>
              <p className="mt-2 text-xs text-neutral-500">
                {r.members.length} member{r.members.length === 1 ? "" : "s"} · ends {r.endDate}
                {r.meeting ? ` · meets ${r.meeting.slot.day} ${r.meeting.slot.start}` : ""}
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
