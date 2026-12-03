"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { AgentTrace } from "@/components/broddy/AgentTrace";
import { useShell } from "@/components/shell/ShellContext";
import { Tari } from "@/components/tari/Tari";
import { IconChevronLeft } from "@/components/ui/Icons";
import { celebratePoints, readNdjson, signedInName } from "@/lib/forumClient";
import { boardOf, sourceHref, TARI_MENTION, type ForumPost, type ForumReply } from "@/lib/forumTypes";
import { profileStore } from "@/lib/profileStore";
import { api, identityHeaders } from "@/lib/shared";
import { reactTari } from "@/lib/tariReaction";
import { showToast } from "@/lib/toast";
import type { TraceStep } from "@/lib/trace";
import { BlockedNote, ReportMenu, SampleBadge, Stars, timeAgo, UpvoteButton } from "./bits";

type Thread = { post: ForumPost; replies: ForumReply[] };

export function ForumThread({ id }: { id: string }) {
  const { openProfile } = useShell();
  const signedIn = Boolean(profileStore.useValue().name?.trim());
  const [thread, setThread] = useState<Thread | null | "missing">(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [blocked, setBlocked] = useState<{ reason: string; suggestion?: string } | null>(null);
  const [tariLive, setTariLive] = useState<TraceStep[] | null>(null);
  const asking = useRef(false);

  const load = useCallback(async () => {
    const { ok, status, data } = await api<Thread>(`/api/forum/thread?id=${encodeURIComponent(id)}`);
    if (ok) setThread(data);
    else if (status === 404) setThread("missing");
  }, [id]);

  useEffect(() => {
    const first = setTimeout(() => void load(), 0);
    const t = setInterval(() => void load(), 8000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [load]);

  const needSignIn = () => {
    showToast("Sign in (demo) with your name first.");
    openProfile();
  };

  const askTari = useCallback(async () => {
    if (asking.current) return;
    asking.current = true;
    setTariLive([]);
    reactTari("thinking", 60_000);
    try {
      const res = await fetch("/api/forum/tari", { method: "POST", headers: { ...identityHeaders(), "content-type": "application/json" }, body: JSON.stringify({ postId: id }) });
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        if (res.status !== 409) showToast(d.error ?? "Tari couldn't answer right now.");
      } else {
        await readNdjson<{ t: string; step?: TraceStep; reply?: ForumReply; text?: string }>(res, (e) => {
          if (e.t === "step" && e.step) setTariLive((s) => {
            const list = [...(s ?? [])];
            const i = list.findIndex((x) => x.id === e.step!.id);
            if (i >= 0) list[i] = e.step!;
            else list.push(e.step!);
            return list;
          });
          if (e.t === "reply" && e.reply) {
            setThread((t) => (t && t !== "missing" ? { post: { ...t.post, tariAnswered: true }, replies: [...t.replies, e.reply!] } : t));
            reactTari("happy", 3000);
          }
          if (e.t === "error") {
            showToast(e.text ?? "Tari couldn't answer right now.");
            reactTari("worried", 3000);
          }
        });
      }
    } finally {
      setTariLive(null);
      asking.current = false;
      void load();
    }
  }, [id, load]);

  // Someone mentioned @Tari and Tari hasn't answered yet: ask (once per thread, enforced by the server).
  const t = thread && thread !== "missing" ? thread : null;
  const mentioned = Boolean(t && t.post.board === "qa" && !t.post.tariAnswered && [t.post.text, ...t.replies.filter((r) => !r.isTari).map((r) => r.text)].some((x) => TARI_MENTION.test(x)));
  useEffect(() => {
    if (mentioned && signedIn && !t?.post.pending) void askTari();
  }, [mentioned, signedIn, t?.post.pending, askTari]);

  if (thread === null) return <div className="mx-auto mt-10 h-60 max-w-3xl animate-pulse rounded-2xl bg-neutral-100" />;
  if (thread === "missing")
    return (
      <div className="mx-auto max-w-xl px-6 pt-24 text-center">
        <h1 className="text-2xl font-bold">This post isn&apos;t available</h1>
        <p className="mt-2 text-neutral-600">It may have been removed by the moderators.</p>
        <Link href="/forum" className="mt-6 inline-block rounded-full bg-black px-5 py-2.5 text-sm font-medium text-white">
          Back to the forum
        </Link>
      </div>
    );

  const { post, replies } = thread;
  const board = boardOf(post.board);

  async function voteOn(targetId: string, on: boolean) {
    if (!signedInName()) return needSignIn();
    const { ok, data } = await api<{ votes?: number; votedByMe?: boolean; error?: string }>("/api/forum/vote", { body: { targetId, postId: id, on } });
    if (!ok) return showToast(data.error ?? "Couldn't vote right now.");
    setThread((th) => {
      if (!th || th === "missing") return th;
      if (targetId === th.post.id) return { ...th, post: { ...th.post, votes: data.votes!, votedByMe: data.votedByMe } };
      return { ...th, replies: th.replies.map((r) => (r.id === targetId ? { ...r, votes: data.votes!, votedByMe: data.votedByMe } : r)) };
    });
    if (on) showToast("Upvoted: +2 points for the author.");
  }

  async function markSolved(solved: boolean, replyId?: string) {
    const { ok } = await api("/api/forum/solved", { body: { postId: id, solved, replyId } });
    if (ok) {
      setThread((th) => (th && th !== "missing" ? { ...th, post: { ...th.post, solved, acceptedReplyId: solved ? replyId : undefined } } : th));
      if (solved) reactTari("celebrating", 3000);
    }
  }

  async function sendReply(e: React.FormEvent) {
    e.preventDefault();
    if (!signedInName()) return needSignIn();
    if (text.trim().length < 2) return;
    setBusy(true);
    setBlocked(null);
    const { ok, status, data } = await api<{ reply?: ForumReply; awarded?: number; error?: string; suggestion?: string }>("/api/forum/reply", { body: { postId: id, text } });
    setBusy(false);
    if (!ok || !data.reply) {
      if (status === 422) setBlocked({ reason: data.error ?? "", suggestion: data.suggestion });
      else showToast(data.error ?? "Couldn't reply right now.");
      return;
    }
    setThread((th) => (th && th !== "missing" ? { ...th, replies: [...th.replies, data.reply!] } : th));
    setText("");
    celebratePoints(data.awarded ?? 0, "your reply");
  }

  const canMention = post.board === "qa" && !post.tariAnswered && !tariLive;

  return (
    <div className="mx-auto max-w-3xl px-4 pb-24 pt-6 sm:px-8 sm:pt-8">
      <Link href="/forum" className="inline-flex h-9 items-center gap-1 text-sm text-neutral-600 hover:text-black">
        <IconChevronLeft width={16} height={16} /> {board?.name ?? "Forum"}
      </Link>

      <article className="mt-2 rounded-2xl border border-neutral-200 p-5">
        <div className="flex flex-wrap items-center gap-2">
          {post.solved && <span className="rounded-full bg-black px-2 py-0.5 text-[11px] font-semibold text-white">Solved</span>}
          {post.pending && <span className="rounded-full border border-black px-2 py-0.5 text-[11px] font-semibold">Waiting for the AI check (only you see it)</span>}
          {post.isSample && <SampleBadge />}
          {post.topic && (
            <span className="flex items-center gap-1.5 text-sm font-semibold">
              {post.topic} <Stars value={post.rating ?? 0} />
            </span>
          )}
        </div>
        <h1 className="mt-2 text-2xl font-bold leading-tight tracking-tight">{post.title}</h1>
        <p className="mt-1 text-xs text-neutral-500">
          {post.authorName} · {timeAgo(post.createdAt)}
        </p>
        <p className="mt-4 whitespace-pre-wrap text-[15px] leading-relaxed">{post.text}</p>
        {post.photo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={post.photo} alt={post.topic ? `Photo of ${post.topic}` : "Photo"} className="mt-4 max-h-96 w-full rounded-xl border border-neutral-200 object-cover" />
        )}
        {post.tags.length > 0 && (
          <p className="mt-4 flex flex-wrap gap-1.5">
            {post.tags.map((t) => (
              <span key={t} className="rounded-full bg-neutral-100 px-2.5 py-1 text-xs text-neutral-700">
                {t}
              </span>
            ))}
          </p>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <UpvoteButton votes={post.votes} active={post.votedByMe} disabled={post.mine} onClick={() => void voteOn(post.id, !post.votedByMe)} />
          {post.mine && post.board === "qa" && (
            <button type="button" onClick={() => void markSolved(!post.solved)} className="h-9 rounded-full border border-black px-3 text-sm font-semibold hover:bg-neutral-100">
              {post.solved ? "Mark as not solved" : "Mark as solved"}
            </button>
          )}
          <span className="flex-1" />
          {!post.mine && <ReportMenu targetId={post.id} kind="forum-post" />}
        </div>
      </article>

      <h2 className="mt-8 text-lg font-bold">
        {replies.length} repl{replies.length === 1 ? "y" : "ies"}
      </h2>
      <ul className="mt-3 space-y-3">
        {replies.map((r) => (
          <li key={r.id} className={`rounded-2xl border p-4 ${r.isTari ? "border-black" : r.id === post.acceptedReplyId ? "border-2 border-black" : "border-neutral-200"}`}>
            <div className="flex items-center gap-2">
              {r.isTari && <Tari mood="happy" size={28} crop="face" />}
              <span className="text-sm font-semibold">{r.authorName}</span>
              <span className="text-xs text-neutral-500">{timeAgo(r.createdAt)}</span>
              {r.isSample && <SampleBadge />}
              {r.pending && <span className="text-[11px] font-semibold">Waiting for the AI check</span>}
              {r.id === post.acceptedReplyId && <span className="ml-auto rounded-full bg-black px-2 py-0.5 text-[11px] font-semibold text-white">Accepted answer</span>}
            </div>
            {r.isTari && r.trace && <div className="mt-2"><AgentTrace steps={r.trace} /></div>}
            <p className="mt-2 whitespace-pre-wrap text-[15px] leading-relaxed">{r.text}</p>
            {r.sources && r.sources.length > 0 && (
              <p className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-neutral-500">Sources:</span>
                {r.sources.map((s) => {
                  const href = sourceHref(s);
                  return href ? (
                    <Link key={s.kind + s.id} href={href} className="rounded-full border border-neutral-300 px-2 py-0.5 hover:border-black">
                      {s.label}
                    </Link>
                  ) : (
                    <span key={s.kind + s.id} className="rounded-full border border-neutral-300 px-2 py-0.5">
                      {s.label}
                    </span>
                  );
                })}
              </p>
            )}
            <div className="mt-3 flex items-center gap-2">
              <UpvoteButton votes={r.votes} active={r.votedByMe} disabled={r.mine} onClick={() => void voteOn(r.id, !r.votedByMe)} />
              {post.mine && post.board === "qa" && !r.mine && r.id !== post.acceptedReplyId && (
                <button type="button" onClick={() => void markSolved(true, r.id)} className="h-9 rounded-full px-3 text-xs font-semibold text-neutral-700 hover:bg-neutral-100">
                  Accept answer
                </button>
              )}
              <span className="flex-1" />
              {!r.mine && !r.isTari && <ReportMenu targetId={r.id} kind="forum-reply" />}
            </div>
          </li>
        ))}
        {tariLive && (
          <li className="rounded-2xl border border-black p-4" aria-live="polite">
            <div className="flex items-center gap-2">
              <Tari mood="thinking" size={28} crop="face" />
              <span className="text-sm font-semibold">Tari is answering…</span>
            </div>
            <div className="mt-2">
              <AgentTrace steps={tariLive} live />
            </div>
          </li>
        )}
      </ul>

      <form onSubmit={sendReply} className="mt-6 space-y-2">
        {blocked && <BlockedNote reason={blocked.reason} suggestion={blocked.suggestion} onUse={blocked.suggestion ? () => setText(blocked.suggestion!) : undefined} />}
        <label htmlFor="reply" className="text-sm font-semibold">
          Your reply
        </label>
        <textarea id="reply" value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={1500} placeholder={signedIn ? (canMention ? "Write a reply, or mention @Tari" : "Write a reply") : "Sign in (demo) to reply"} className="w-full rounded-xl border border-neutral-300 px-3 py-2.5 text-[15px] outline-none focus:border-black" />
        <div className="flex items-center justify-between gap-2">
          {canMention ? (
            <button type="button" onClick={() => setText((x) => (TARI_MENTION.test(x) ? x : `@Tari ${x}`))} className="inline-flex h-11 items-center gap-2 rounded-full border border-black px-3 text-sm font-semibold hover:bg-neutral-100">
              <Tari mood="idle" size={22} crop="face" /> Ask @Tari
            </button>
          ) : (
            <span className="text-xs text-neutral-500">{post.tariAnswered ? "Tari already answered in this thread." : ""}</span>
          )}
          <button type="submit" disabled={busy || text.trim().length < 2} className="h-11 rounded-full bg-black px-5 text-sm font-semibold text-white disabled:opacity-50">
            {busy ? "Checking…" : "Reply"}
          </button>
        </div>
      </form>
    </div>
  );
}
