// File-name rules shared by the browser and the server.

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

export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
export const FILE_TYPES = [...IMAGE_TYPES, "application/pdf"];
