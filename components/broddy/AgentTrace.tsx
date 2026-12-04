"use client";

import { useState } from "react";
import { formatMs, traceSummary, type TraceStep } from "@/lib/trace";

/** Status marks drawn by us (monochrome): running = a little clock whose hand spins. */
function StatusMark({ status }: { status: TraceStep["status"] }) {
  const box = "flex size-5 shrink-0 items-center justify-center rounded-full";
  if (status === "running")
    return (
      <span className={`${box} border-2 border-black`} aria-label="running">
        <svg width="10" height="10" viewBox="0 0 10 10" className="trace-spin" aria-hidden>
          <line x1="5" y1="5" x2="5" y2="1.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      </span>
    );
  if (status === "ok")
    return (
      <span className={`${box} bg-accent-orange text-black`} aria-label="passed">
        <svg width="10" height="10" viewBox="0 0 12 12" fill="none" aria-hidden>
          <path d="M2.5 6.2l2.2 2.2 4.8-5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    );
  if (status === "fail")
    return (
      <span className={`${box} border-2 border-black bg-white`} aria-label="failed">
        <svg width="9" height="9" viewBox="0 0 10 10" aria-hidden>
          <path d="M2 2l6 6M8 2l-6 6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      </span>
    );
  return (
    <span className={`${box} border-2 border-dashed border-black bg-accent-yellow`} aria-label="retrying">
      <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden>
        <path d="M9.5 4.5A4 4 0 1 0 10 7.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M10 1.8v3h-3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

/**
 * Live list of the agent's real tool runs. Open while the reply is being made, collapsed afterwards
 * (click the summary to reopen).
 */
export function AgentTrace({ steps, live = false }: { steps: TraceStep[]; live?: boolean }) {
  const [open, setOpen] = useState(false);
  if (!steps.length) return null;
  const expanded = live || open;
  const failedAndFixed = steps.some((s) => s.status === "retry");

  return (
    <div className={`mb-2 rounded-2xl border bg-white text-[13px] leading-snug ${failedAndFixed ? "border-black" : "border-neutral-300"}`}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        disabled={live}
        aria-expanded={expanded}
        className="flex w-full items-center gap-2 rounded-2xl px-3 py-2 text-left disabled:cursor-default"
      >
        <span className="font-semibold">{live ? "Working on it" : "How I got this"}</span>
        <span className="min-w-0 flex-1 truncate text-neutral-600">{live ? `${steps.length} step${steps.length === 1 ? "" : "s"}…` : traceSummary(steps)}</span>
        {!live && (
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={`shrink-0 transition-transform ${expanded ? "rotate-180" : ""}`} aria-hidden>
            <path d="M6 9l6 6 6-6" />
          </svg>
        )}
      </button>
      {expanded && (
        <ol className="space-y-1.5 border-t border-neutral-200 px-3 pb-2.5 pt-2" aria-label="Agent steps">
          {steps.map((s) => (
            <li key={s.id} className="flex animate-fade-up items-start gap-2">
              <StatusMark status={s.status} />
              <div className="min-w-0 flex-1">
                <p className="flex items-baseline gap-1.5">
                  <span className="font-mono text-[12.5px] font-semibold">{s.tool}</span>
                  <span className="min-w-0 truncate text-neutral-500">{s.input}</span>
                </p>
                {s.result && (
                  <p className={`mt-0.5 ${s.status === "fail" ? "font-semibold" : s.status === "retry" ? "italic" : "text-neutral-700"}`}>→ {s.result}</p>
                )}
              </div>
              <span className="shrink-0 pt-0.5 text-[11px] tabular-nums text-neutral-500">{formatMs(s.ms)}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
