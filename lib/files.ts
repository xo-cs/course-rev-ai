// File storage (server only): Vercel Blob. Images and PDFs, max 5MB, sanitized names.
// Uploads go straight from the browser to Blob with a short-lived client token (lib route
// /api/files/upload), so files up to 5MB work despite the 4.5MB Function body limit.
// Client tokens need BLOB_READ_WRITE_TOKEN ("Add a read-write token env var" when connecting the store).
import "server-only";
import { del } from "@vercel/blob";
import { FILE_TYPES, IMAGE_TYPES, MAX_FILE_BYTES, sanitizeFileName } from "./fileNames";

export { FILE_TYPES, IMAGE_TYPES, MAX_FILE_BYTES, sanitizeFileName };

/** Blob store access mode (chosen when the store was created). Public is recommended for this app. */
export const BLOB_ACCESS = process.env.BLOB_ACCESS === "private" ? "private" : "public";

export const filesConfigured = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN);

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
