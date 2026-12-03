"use client";

// Client side of shared storage. "shared" = the server has Redis and is the source of truth;
// "local" = no shared store, everything stays in localStorage like before (the site never breaks).
import { createMemoryStore } from "./memoryStore";
import { getUserId, profileStore } from "./profileStore";

export type SharedMode = "unknown" | "shared" | "local";
export const sharedMode = createMemoryStore<SharedMode>("unknown");

export function identityHeaders(): Record<string, string> {
  const name = profileStore.get().name?.trim() ?? "";
  return { "x-crai-uid": getUserId(), ...(name ? { "x-crai-name": encodeURIComponent(name) } : {}) };
}

/** fetch with the demo identity headers + JSON body. */
export async function api<T = unknown>(path: string, init: { method?: string; body?: unknown } = {}): Promise<{ ok: boolean; status: number; data: T }> {
  try {
    const res = await fetch(path, {
      method: init.method ?? (init.body ? "POST" : "GET"),
      headers: { ...identityHeaders(), ...(init.body ? { "content-type": "application/json" } : {}) },
      body: init.body ? JSON.stringify(init.body) : undefined,
      cache: "no-store",
    });
    const data = (await res.json().catch(() => ({}))) as T;
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: {} as T };
  }
}

export const isShared = () => sharedMode.get() === "shared";
