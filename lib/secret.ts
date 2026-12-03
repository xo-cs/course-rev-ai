// Server-side signing secret (moderation tickets, file links). MODERATION_SECRET if set,
// otherwise derived from keys that only the server has.
import "server-only";
import { createHash } from "node:crypto";

export const appSecret = () =>
  process.env.MODERATION_SECRET || createHash("sha256").update(`crai:${process.env.ADMIN_PASSCODE ?? ""}:${process.env.GEMINI_API_KEY ?? "dev"}`).digest("hex");
