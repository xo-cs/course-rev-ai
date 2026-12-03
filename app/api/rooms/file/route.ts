// Register a file uploaded to Blob (images are AI-checked first). Images and PDFs, max 5MB.
import { str } from "@/lib/apiInput";
import { sharedRateLimit } from "@/lib/db";
import { FILE_TYPES } from "@/lib/files";
import { userFromHeaders } from "@/lib/identity";
import { addFile } from "@/lib/rooms";

export const maxDuration = 30;

export async function POST(req: Request) {
  const user = userFromHeaders(req);
  if (!user) return Response.json({ error: "Sign in (demo) first." }, { status: 401 });
  if (!(await sharedRateLimit(`rooms:file:${user.key}`, 20, 600))) return Response.json({ error: "Too many files. Try again soon." }, { status: 429 });
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const type = str(b.type, 40);
  if (!FILE_TYPES.includes(type)) return Response.json({ error: "Images and PDFs only." }, { status: 400 });
  const r = await addFile(user, str(b.code, 6).toUpperCase(), { url: str(b.url, 500), name: str(b.name, 120), size: Number(b.size) || 0, type });
  if (!r.ok) return Response.json({ error: r.error, suggestion: "suggestion" in r ? r.suggestion : undefined }, { status: r.status });
  return Response.json({ file: r.file });
}
