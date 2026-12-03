// Forum photo, streamed from the private Blob store only if the post is visible (or for an admin).
import { cookies } from "next/headers";
import { ADMIN_COOKIE, isAdminToken } from "@/lib/adminAuth";
import { str } from "@/lib/apiInput";
import { fileResponse, readFile } from "@/lib/files";
import { photoFor } from "@/lib/forum";

export async function GET(req: Request) {
  const postId = str(new URL(req.url).searchParams.get("post"), 80);
  const admin = isAdminToken((await cookies()).get(ADMIN_COOKIE)?.value);
  const photo = postId ? await photoFor(postId, { admin }) : null;
  const f = photo && (await readFile(photo.url));
  if (!photo || !f || !f.contentType.startsWith("image/")) return new Response("Not found", { status: 404 });
  return fileResponse(f, photo.name, false);
}
