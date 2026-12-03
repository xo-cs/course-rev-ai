"use client";

import { useState, useSyncExternalStore } from "react";

const subscribe = () => () => {};

/** The MCP URL for whatever host this page is served from, with a copy button. */
export function CopyUrl() {
  const url = useSyncExternalStore(
    subscribe,
    () => `${window.location.origin}/api/mcp`,
    () => "/api/mcp",
  );
  const [copied, setCopied] = useState(false);
  return (
    <div className="mt-3 flex flex-col gap-2 sm:flex-row">
      <input
        readOnly
        value={url}
        aria-label="MCP server URL"
        onFocus={(e) => e.currentTarget.select()}
        className="h-12 min-w-0 flex-1 rounded-full border border-neutral-300 px-4 font-mono text-[15px] outline-none focus:border-black"
      />
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
          } catch {
            /* clipboard blocked: the field is selectable */
          }
        }}
        className="h-12 shrink-0 rounded-full bg-black px-6 font-semibold text-white hover:bg-neutral-800"
      >
        {copied ? "Copied" : "Copy URL"}
      </button>
    </div>
  );
}
