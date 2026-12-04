"use client";

import { useShell } from "@/components/shell/ShellContext";
import { chatStore } from "@/lib/chatStore";

/** Entry point: opens Tari and starts "Plan my semester". */
export function PlanButton({ className = "" }: { className?: string }) {
  const { openBroddy } = useShell();
  return (
    <button
      type="button"
      onClick={() => {
        openBroddy();
        chatStore.startPlanning();
      }}
      className={`inline-flex h-11 items-center rounded-full btn-primary px-5 text-sm font-semibold ${className}`}
    >
      Plan my semester
    </button>
  );
}
