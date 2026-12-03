// File storage (server only): Vercel Blob. Images and PDFs, max 5MB, sanitized names.
// Uploads go straight from the browser to Blob with a short-lived client token (lib route
// /api/files/upload), so files up to 5MB work despite the 4.5MB Function body limit.
// Client tokens need BLOB_READ_WRITE_TOKEN ("Add a read-write token env var" when connecting the store).
import "server-only";
import { del } from "@vercel/blob";

export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
export const FILE_TYPES = [...IMAGE_TYPES, "application/pdf"];
/** Blob store access mode (chosen when the store was created). Public is recommended for this app. */
export const BLOB_ACCESS = process.env.BLOB_ACCESS === "private" ? "private" : "public";

export const filesConfigured = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN);

/** "My Report (final)!!.PDF" -> "my-report-final.pdf"; keeps Korean/Cyrillic letters. */
export function sanitizeFileName(name: string) {
  const dot = name.lastIndexOf(".");
  const ext = (dot > 0 ? name.slice(dot + 1) : "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5);
  const base = (dot > 0 ? name.slice(0, dot) : name)
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `${base || "file"}${ext ? `.${ext}` : ""}`;
}

/** Upload paths we hand out tokens for: forum/<id>/<name> or rooms/<CODE>/<name>. */
export function allowedPath(pathname: string) {
  return /^(forum\/[a-z0-9_]+|rooms\/[A-Z0-9]{6})\/[\p{L}\p{N}._-]{1,80}$/u.test(pathname);
}

/** Only blob URLs from our own store are accepted back from the client. */
export function isOurBlobUrl(url: string) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && /\.blob\.vercel-storage\.com$/.test(u.hostname);
  } catch {
    return false;
  }
}

export async function deleteFiles(urls: string[]) {
  const list = urls.filter(isOurBlobUrl);
  if (!list.length || !filesConfigured()) return;
  try {
    await del(list);
  } catch (e) {
    console.warn("[files] delete failed", String(e).slice(0, 160));
  }
}
