"use client";

// Browser side of the forum and project rooms: calls with the demo identity, Blob uploads, reports.
import { uploadPresigned } from "@vercel/blob/client";
import { FILE_TYPES, IMAGE_TYPES, MAX_FILE_BYTES, sanitizeFileName } from "./fileNames";
import { createLocalStore } from "./localStore";
import { pointsStore } from "./pointsStore";
import { profileStore } from "./profileStore";
import { api, identityHeaders } from "./shared";
import { reactTari } from "./tariReaction";
import { showToast } from "./toast";

export const signedInName = () => profileStore.get().name?.trim() ?? "";

/**
 * Upload straight to Vercel Blob (presigned URL from /api/files/upload). Returns the stored URL, which
 * only the server can read (private store); the app shows files through its own access-checked routes.
 */
export async function uploadFile(folder: string, file: File, opts: { imagesOnly?: boolean; access?: "public" | "private" } = {}) {
  const types = opts.imagesOnly ? IMAGE_TYPES : FILE_TYPES;
  if (!types.includes(file.type)) throw new Error(opts.imagesOnly ? "Photos only (JPG, PNG, WebP or GIF)." : "Images and PDFs only.");
  if (file.size > MAX_FILE_BYTES) throw new Error("Max 5MB per file.");
  // A random prefix keeps names unique (the presigned token is scoped to this exact path).
  const rand = Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => b.toString(36).padStart(2, "0")).join("").slice(0, 8);
  const blob = await uploadPresigned(`${folder}/${rand}-${sanitizeFileName(file.name)}`.slice(0, 120), file, {
    access: opts.access ?? "private",
    handleUploadUrl: "/api/files/upload",
    headers: identityHeaders(),
    contentType: file.type,
  });
  return blob.url;
}

/** Points feedback after a post / reply / vote: toast + proud Tari + refresh the chip. */
export function celebratePoints(awarded: number, what: string) {
  void pointsStore.hydrate();
  if (awarded > 0) {
    reactTari("proud", 4000);
    showToast(`+${awarded} points: ${what}.`);
  }
}

const reported = createLocalStore<Record<string, string>>("crai.reports.forum.v1", {});
export const useReported = () => reported.useValue();
export async function reportItem(targetId: string, reason: string, kind: string) {
  if (reported.get()[targetId]) return;
  reported.set((m) => ({ ...m, [targetId]: reason }));
  await api("/api/data/report", { body: { targetId, reason, kind } });
  showToast("Thanks, the university team will review it.");
}

/** Reads an NDJSON stream line by line. */
export async function readNdjson<T>(res: Response, onEvent: (e: T) => void) {
  const reader = res.body?.getReader();
  if (!reader) return;
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (line) onEvent(JSON.parse(line) as T);
    }
  }
}
