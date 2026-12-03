"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useShell } from "@/components/shell/ShellContext";
import { LiveTari } from "@/components/tari/LiveTari";
import { IconPlus, IconSearch } from "@/components/ui/Icons";
import { createLocalStore } from "@/lib/localStore";
import { BOARDS, boardOf, TARI_MENTION, type BoardId, type ForumPost } from "@/lib/forumTypes";
import { pointsStore } from "@/lib/pointsStore";
import { profileStore } from "@/lib/profileStore";
import { api } from "@/lib/shared";
import { showToast } from "@/lib/toast";
import { PostComposer } from "./PostComposer";
import { SampleBadge, Stars, timeAgo } from "./bits";

const lastBoard = createLocalStore<BoardId>("crai.forum.board.v1", "qa");

export function ForumHome() {
  const router = useRouter();
  const { openProfile } = useShell();
  const boardId = lastBoard.useValue();
  const board = boardOf(boardId) ?? BOARDS[0];
  const signedIn = Boolean(profileStore.useValue().name?.trim());
  const { forumToday, forumCap } = pointsStore.usePoints();
  const [posts, setPosts] = useState<ForumPost[] | null>(null);
  const [q, setQ] = useState("");
  const [files, setFiles] = useState<{ on: boolean; access: "public" | "private" }>({ on: false, access: "public" });
  const [composing, setComposing] = useState(false);

  const load = useCallback(async () => {
    const { ok, data } = await api<{ posts: ForumPost[]; files: boolean; fileAccess: "public" | "private" }>(`/api/forum?board=${board.id}&q=${encodeURIComponent(q)}`);
    if (ok) {
      setPosts(data.posts);
      setFiles({ on: data.files, access: data.fileAccess });
    } else setPosts((p) => p ?? []);
  }, [board.id, q]);

  useEffect(() => {
    const t = setTimeout(() => void load(), q ? 250 : 0);
    const i = setInterval(() => void load(), 15_000);
    return () => {
      clearTimeout(t);
      clearInterval(i);
    };
  }, [load, q]);

  const needSignIn = () => {
    showToast("Sign in (demo) with your name to post.");
    openProfile();
  };

  return (
    <div className="mx-auto max-w-4xl px-4 pb-20 pt-6 sm:px-8 sm:pt-10">
      <header className="flex items-start gap-4">
        <LiveTari size={64} crop="face" className="hidden shrink-0 sm:block" />
        <div className="min-w-0 flex-1">
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Campus forum</h1>
          <p className="mt-2 text-[15px] text-neutral-600">Ask, answer and review campus life. Mention @Tari in a question and Tari answers from our data.</p>
        </div>
      </header>

      <div role="tablist" aria-label="Boards" className="mt-6 flex gap-1 overflow-x-auto border-b border-neutral-200">
        {BOARDS.map((b) => (
          <button
            key={b.id}
            type="button"
            role="tab"
            aria-selected={b.id === board.id}
            onClick={() => {
              lastBoard.set(b.id);
              setPosts(null);
            }}
            className={`-mb-px h-11 shrink-0 border-b-2 px-3 text-[15px] font-semibold ${b.id === board.id ? "border-black" : "border-transparent text-neutral-500 hover:text-black"}`}
          >
            {b.name}
            {b.ko && <span className="ml-1.5 font-normal text-neutral-500">{b.ko}</span>}
          </button>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <p className="min-w-0 flex-1 text-sm text-neutral-600">{board.blurb}</p>
        <label className="relative">
          <span className="sr-only">Search this board</span>
          <IconSearch width={16} height={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className="h-11 w-44 rounded-full border border-neutral-300 pl-9 pr-3 text-sm outline-none focus:border-black" />
        </label>
        <button type="button" onClick={() => (signedIn ? setComposing(true) : needSignIn())} className="inline-flex h-11 items-center gap-1.5 rounded-full bg-black px-4 text-sm font-semibold text-white">
          <IconPlus width={16} height={16} />
          {board.kind === "topic" ? "Write a review" : "Ask a question"}
        </button>
      </div>
      {signedIn && (
        <p className="mt-2 text-xs text-neutral-500">
          Forum points today: {forumToday}/{forumCap} · +2 per post or reply, +5 per helpful review, +2 per upvote you receive
        </p>
      )}

      <ul className="mt-5 space-y-3" aria-busy={posts === null}>
        {posts === null &&
          [0, 1, 2].map((i) => <li key={i} className="h-28 animate-pulse rounded-2xl bg-neutral-100" />)}
        {posts?.length === 0 && <li className="rounded-2xl border border-dashed border-neutral-300 p-8 text-center text-neutral-600">{q ? "Nothing matches your search." : "No posts yet. Be the first!"}</li>}
        {posts?.map((p) => (
          <li key={p.id}>
            <Link href={`/forum/${p.id}`} className="flex gap-4 rounded-2xl border border-neutral-200 p-4 transition-colors hover:border-black">
              <div className="flex w-12 shrink-0 flex-col items-center gap-1 pt-0.5 text-center">
                <span className="text-lg font-bold tabular-nums">{p.votes}</span>
                <span className="text-[11px] text-neutral-500">votes</span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  {p.solved && <span className="rounded-full bg-black px-2 py-0.5 text-[11px] font-semibold text-white">Solved</span>}
                  {p.pending && <span className="rounded-full border border-black px-2 py-0.5 text-[11px] font-semibold">Waiting for the AI check</span>}
                  {p.isSample && <SampleBadge />}
                  {p.topic && (
                    <span className="flex items-center gap-1.5 text-sm font-semibold">
                      {p.topic} <Stars value={p.rating ?? 0} size={13} />
                    </span>
                  )}
                </div>
                <h2 className="mt-1 text-[17px] font-semibold leading-snug">{p.title}</h2>
                <p className="mt-1 line-clamp-2 text-sm text-neutral-600">{p.text}</p>
                <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-neutral-500">
                  <span>{p.authorName}</span>
                  <span>{timeAgo(p.createdAt)}</span>
                  <span>
                    {p.replyCount} repl{p.replyCount === 1 ? "y" : "ies"}
                  </span>
                  {p.tags.slice(0, 3).map((t) => (
                    <span key={t} className="rounded-full bg-neutral-100 px-2 py-0.5 text-neutral-700">
                      {t}
                    </span>
                  ))}
                </p>
              </div>
              {p.photo && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.photo} alt="" className="hidden size-20 shrink-0 rounded-xl border border-neutral-200 object-cover sm:block" />
              )}
            </Link>
          </li>
        ))}
      </ul>

      <PostComposer
        board={board}
        open={composing}
        onClose={() => setComposing(false)}
        files={files.on}
        fileAccess={files.access}
        needSignIn={needSignIn}
        onPosted={(p) => {
          setPosts((list) => [p, ...(list ?? [])]);
          if (p.board === "qa" && TARI_MENTION.test(p.text)) router.push(`/forum/${p.id}`);
        }}
      />
    </div>
  );
}
