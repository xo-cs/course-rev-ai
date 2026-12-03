// File storage (server only): a PRIVATE Vercel Blob store. Images and PDFs, max 5MB, sanitized names.
// - Uploads: the browser PUTs straight to Blob with a short-lived presigned URL from /api/files/upload
//   (works with OIDC auth: BLOB_STORE_ID + Vercel's OIDC token; no read-write token needed).
// - Reads: never a raw blob URL. Files are streamed by /api/files/forum (post must be visible) and
//   /api/files/room (signed link bound to a room member), which re-check access on every request.
import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { del, get } from "@vercel/blob";
import { FILE_TYPES, IMAGE_TYPES, MAX_FILE_BYTES, sanitizeFileName } from "./fileNames";
import { appSecret } from "./secret";

export { FILE_TYPES, IMAGE_TYPES, MAX_FILE_BYTES, sanitizeFileName };

/** Our store is private (set BLOB_ACCESS=public only for a public store). */
export const BLOB_ACCESS: "public" | "private" = process.env.BLOB_ACCESS === "public" ? "public" : "private";

/** Blob works with a read-write token, or OIDC: BLOB_STORE_ID + VERCEL_OIDC_TOKEN (local) / Vercel's runtime token. */
export const filesConfigured = () =>
  Boolean(process.env.BLOB_READ_WRITE_TOKEN || (process.env.BLOB_STORE_ID && (process.env.VERCEL_OIDC_TOKEN || process.env.VERCEL)));

/** Upload paths we sign for: forum/<id>/<name> or rooms/<CODE>/<name>. */
export function allowedPath(pathname: string) {
  return /^(forum\/[a-z0-9_]+|rooms\/[A-Z0-9]{6})\/[\p{L}\p{N}._-]{1,80}$/u.test(pathname);
}

const storeId = () => (process.env.BLOB_STORE_ID ?? "").replace(/^store_/, "").toLowerCase();

/** Only blob URLs from our own store are accepted back from the client. */
export function isOurBlobUrl(url: string) {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" || !/\.blob\.vercel-storage\.com$/.test(u.hostname)) return false;
    const id = storeId();
    return !id || u.hostname.toLowerCase().startsWith(`${id}.`);
  } catch {
    return false;
  }
}

/** Reads a stored file (private store) as a stream. */
export async function readFile(url: string) {
  if (!isOurBlobUrl(url)) return null;
  try {
    const r = await get(url, { access: BLOB_ACCESS });
    if (!r || r.statusCode !== 200) return null;
    return { stream: r.stream, contentType: r.blob.contentType, size: r.blob.size };
  } catch (e) {
    console.warn("[files] read failed", String(e).slice(0, 160));
    return null;
  }
}

/** Reads a stored file fully (for the AI image check). */
export async function readFileBytes(url: string) {
  const f = await readFile(url);
  if (!f) return null;
  const buf = Buffer.from(await new Response(f.stream).arrayBuffer());
  return { buf, contentType: f.contentType };
}

/** Streams a file to the browser: private cache, no sniffing, download name sanitized. */
export function fileResponse(f: { stream: ReadableStream<Uint8Array>; contentType: string; size: number }, name: string, download: boolean) {
  const type = FILE_TYPES.includes(f.contentType) ? f.contentType : "application/octet-stream";
  const ext = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "application/pdf": "pdf" }[type];
  const safe = sanitizeFileName(name);
  const filename = ext && !safe.endsWith(`.${ext}`) ? `${safe.replace(/\.[a-z0-9]{1,5}$/, "")}.${ext}` : safe;
  return new Response(f.stream, {
    headers: {
      "content-type": type,
      "content-length": String(f.size),
      "content-disposition": `${download ? "attachment" : "inline"}; filename="${filename}"`,
      "cache-control": "private, max-age=300",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    },
  });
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

// ---------- signed room-file links: bound to one member and one file, expire within 2 hours ----------
const sig = (data: string) => createHmac("sha256", appSecret()).update(`file:${data}`).digest("base64url").slice(0, 32);

/** Link for a member: stable for the current hour (so polling doesn't change it), valid up to 2 hours. */
export function roomFileLink(code: string, fileId: string, userKey: string) {
  const exp = (Math.floor(Date.now() / 3_600_000) + 2) * 3_600_000;
  const u = Buffer.from(userKey).toString("base64url");
  return `/api/files/room?code=${code}&id=${fileId}&u=${u}&exp=${exp}&sig=${sig(`${code}|${fileId}|${userKey}|${exp}`)}`;
}

export function verifyRoomFileLink(p: URLSearchParams): { code: string; fileId: string; userKey: string } | null {
  const code = p.get("code") ?? "";
  const fileId = p.get("id") ?? "";
  const exp = Number(p.get("exp"));
  const userKey = Buffer.from(p.get("u") ?? "", "base64url").toString("utf8");
  if (!code || !fileId || !userKey || !(exp > Date.now())) return null;
  const want = Buffer.from(sig(`${code}|${fileId}|${userKey}|${exp}`));
  const got = Buffer.from(p.get("sig") ?? "");
  return want.length === got.length && timingSafeEqual(want, got) ? { code, fileId, userKey } : null;
}
