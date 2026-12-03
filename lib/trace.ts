// Agent trace: one entry per real tool run, streamed to the chat as it happens.
export type StepStatus = "running" | "ok" | "fail" | "retry";

export interface TraceStep {
  id: string;
  /** Tool name as shown, e.g. "search_courses". */
  tool: string;
  /** Short input, e.g. "\"GE light workload Mon/Wed\"". */
  input: string;
  status: StepStatus;
  /** Short result, e.g. "23 candidates". */
  result?: string;
  ms?: number;
}

export function formatMs(ms?: number) {
  if (ms == null) return "";
  if (ms < 1) return "<1 ms";
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(1)} s`;
}

/** "6 steps · 3.1 s · self-corrected once" */
export function traceSummary(steps: TraceStep[]) {
  const total = steps.reduce((n, s) => n + (s.ms ?? 0), 0);
  const retries = steps.filter((s) => s.status === "retry").length;
  const failed = steps.some((s) => s.status === "fail") && !retries;
  return [
    `${steps.length} step${steps.length === 1 ? "" : "s"}`,
    formatMs(total),
    retries ? `self-corrected ${retries === 1 ? "once" : `${retries} times`}` : failed ? "a check failed" : "all checks passed",
  ].join(" · ");
}
