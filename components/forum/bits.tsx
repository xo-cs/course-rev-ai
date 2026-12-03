"use client";

import { useState } from "react";
import { reportItem, useReported } from "@/lib/forumClient";

/** 1-5 rating drawn in black and white. */
function Star({ on, size }: { on: boolean; size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" fill={on ? "#000" : "none"} stroke="#000" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

export function Stars({ value, size = 14 }: { value: number; size?: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" role="img" aria-label={`${value} out of 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} on={i <= value} size={size} />
      ))}
    </span>
  );
}

export function StarInput({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div role="radiogroup" aria-label="Rating" className="flex gap-1">
      {[1, 2, 3, 4, 5].map((i) => (
        <button key={i} type="button" role="radio" aria-checked={value === i} aria-label={`${i} star${i > 1 ? "s" : ""}`} onClick={() => onChange(i)} className="flex size-11 items-center justify-center rounded-full hover:bg-neutral-100">
          <Star on={i <= value} size={26} />
        </button>
      ))}
    </div>
  );
}

export function UpvoteButton({ votes, active, onClick, disabled }: { votes: number; active?: boolean; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={Boolean(active)}
      onClick={onClick}
      disabled={disabled}
      title={disabled ? "You can't upvote your own" : "Upvote"}
      className={`inline-flex h-9 min-w-11 items-center justify-center gap-1.5 rounded-full border px-3 text-sm font-semibold tabular-nums transition-colors disabled:cursor-default disabled:opacity-60 ${
        active ? "border-black bg-black text-white" : "border-neutral-300 hover:border-black"
      }`}
    >
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M12 19V5M5 12l7-7 7 7" />
      </svg>
      {votes}
    </button>
  );
}

const REASONS = ["Insulting or a personal attack", "Hate or harassment", "Spam or off-topic", "Private information", "Other"];

export function ReportMenu({ targetId, kind }: { targetId: string; kind: string }) {
  const done = useReported()[targetId];
  const [open, setOpen] = useState(false);
  if (done) return <span className="inline-flex h-9 items-center px-2 text-xs text-neutral-500">Reported</span>;
  return (
    <span className="relative">
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="inline-flex h-9 items-center gap-1 rounded-full px-2.5 text-xs font-medium text-neutral-600 hover:bg-neutral-100 hover:text-black">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M5 21V4h11l-1.5 4L16 12H5" />
        </svg>
        Report
      </button>
      {open && (
        <span role="menu" className="absolute bottom-full right-0 z-20 mb-1 w-60 animate-fade-up rounded-xl border border-black bg-white p-1 shadow-xl">
          {REASONS.map((r) => (
            <button
              key={r}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                void reportItem(targetId, r, kind);
              }}
              className="flex h-10 w-full items-center rounded-lg px-3 text-left text-sm hover:bg-neutral-100"
            >
              {r}
            </button>
          ))}
        </span>
      )}
    </span>
  );
}

export function SampleBadge() {
  return <span className="rounded-full border border-dashed border-neutral-400 px-2 py-0.5 text-[11px] font-medium text-neutral-500">Sample post</span>;
}

export function timeAgo(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86_400) return `${Math.floor(s / 3600)} h ago`;
  const d = Math.floor(s / 86_400);
  return d === 1 ? "yesterday" : `${d} days ago`;
}

/** Softer message when the AI check blocks something, with its suggestion. */
export function BlockedNote({ reason, suggestion, onUse }: { reason: string; suggestion?: string; onUse?: () => void }) {
  return (
    <div role="alert" className="rounded-xl border-2 border-black p-3 text-sm">
      <p className="font-semibold">Almost! Let&apos;s adjust this a little.</p>
      <p className="mt-1 text-neutral-700">{reason}</p>
      {suggestion && (
        <p className="mt-2 text-neutral-700">
          Try something like: <span className="italic">&ldquo;{suggestion}&rdquo;</span>
          {onUse && (
            <button type="button" onClick={onUse} className="ml-2 font-semibold underline underline-offset-4">
              Use this
            </button>
          )}
        </p>
      )}
    </div>
  );
}
