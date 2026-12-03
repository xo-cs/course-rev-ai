"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { BOARDS } from "@/lib/forumTypes";
import { api } from "@/lib/shared";

interface Item {
  id: string;
  postId: string;
  type: "post" | "reply";
  board: string;
  title: string;
  text: string;
  author: string;
  createdAt: string;
  photo?: string;
  pending?: boolean;
  isSample?: boolean;
  isTari?: boolean;
  hidden: boolean;
  reports: number;
  reasons: string[];
  votes: number;
}

/** Admin "Forum" tab: every post and reply (real names), reported first, hide or unhide. */
export function ForumModeration() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [board, setBoard] = useState("");
  const [onlyReported, setOnlyReported] = useState(false);

  const load = useCallback(async () => {
    const { ok, data } = await api<{ items: Item[] }>("/api/admin/forum");
    if (ok) setItems(data.items);
  }, []);
  useEffect(() => {
    const first = setTimeout(() => void load(), 0);
    const t = setInterval(() => void load(), 20_000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [load]);

  const shown = useMemo(() => (items ?? []).filter((i) => (!board || i.board === board) && (!onlyReported || i.reports > 0)), [items, board, onlyReported]);

  async function toggle(i: Item) {
    setItems((list) => list?.map((x) => (x.id === i.id ? { ...x, hidden: !i.hidden } : x)) ?? null);
    await api("/api/admin/hide", { body: { targetId: i.id, hidden: !i.hidden } });
  }

  const reported = (items ?? []).filter((i) => i.reports > 0 && !i.hidden).length;
  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center gap-2">
        <select value={board} onChange={(e) => setBoard(e.target.value)} className="h-11 rounded-full border border-neutral-300 px-4 text-sm" aria-label="Board">
          <option value="">All boards</option>
          {BOARDS.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
        <button type="button" aria-pressed={onlyReported} onClick={() => setOnlyReported((v) => !v)} className={`h-11 rounded-full border px-4 text-sm font-medium ${onlyReported ? "border-black bg-black text-white" : "border-neutral-300"}`}>
          Reported only
        </button>
        <span className="text-sm text-neutral-600">{items ? `${shown.length} items · ${reported} reported and still visible` : "Loading…"}</span>
      </div>
      <div className="mt-4 overflow-x-auto rounded-2xl border border-neutral-200">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="border-b border-neutral-200 bg-neutral-50 text-xs uppercase tracking-wide text-neutral-500">
            <tr>
              <th className="px-3 py-2.5">Board</th>
              <th className="px-3 py-2.5">Post / reply</th>
              <th className="px-3 py-2.5">Author</th>
              <th className="px-3 py-2.5">Reports</th>
              <th className="px-3 py-2.5">Status</th>
              <th className="px-3 py-2.5" />
            </tr>
          </thead>
          <tbody>
            {shown.map((i) => (
              <tr key={i.id} className={`border-b border-neutral-100 align-top ${i.hidden ? "text-neutral-400" : ""}`}>
                <td className="px-3 py-3 whitespace-nowrap">{BOARDS.find((b) => b.id === i.board)?.name ?? i.board}</td>
                <td className="max-w-md px-3 py-3">
                  <Link href={`/forum/${i.postId}`} className="font-semibold hover:underline">
                    {i.type === "reply" ? "↳ " : ""}
                    {i.title}
                  </Link>
                  <p className="mt-0.5 line-clamp-2 text-neutral-600">{i.text}</p>
                  {i.photo && (
                    <a href={i.photo} target="_blank" rel="noreferrer" className="text-xs underline">
                      Photo
                    </a>
                  )}
                </td>
                <td className="px-3 py-3 whitespace-nowrap">
                  {i.author}
                  {i.isSample && <span className="block text-xs text-neutral-500">Sample</span>}
                  {i.isTari && <span className="block text-xs text-neutral-500">AI answer</span>}
                </td>
                <td className="px-3 py-3">
                  {i.reports ? (
                    <span title={i.reasons.join(", ")} className="font-semibold">
                      {i.reports} · {i.reasons.at(-1)}
                    </span>
                  ) : (
                    <span className="text-neutral-400">–</span>
                  )}
                </td>
                <td className="px-3 py-3 whitespace-nowrap">{i.hidden ? "Hidden" : i.pending ? "Waiting for AI check" : "Visible"}</td>
                <td className="px-3 py-3 text-right">
                  <button type="button" onClick={() => void toggle(i)} className="h-9 rounded-full border border-black px-3 text-xs font-semibold hover:bg-neutral-100">
                    {i.hidden ? "Unhide" : "Hide"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
