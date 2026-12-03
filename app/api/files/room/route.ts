// Room file, streamed from the private Blob store. The link is signed for one member and one file,
// and membership is re-checked on every request (leaving / deleted files / expired link = 404).
import { fileResponse, readFile, verifyRoomFileLink } from "@/lib/files";
import { roomFileFor } from "@/lib/rooms";

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const link = verifyRoomFileLink(params);
  const file = link && (await roomFileFor(link.userKey, link.code, link.fileId));
  const f = file && (await readFile(file.url));
  if (!file || !f) return new Response("Not found", { status: 404 });
  return fileResponse(f, file.name, params.get("download") === "1" || file.type === "application/pdf");
}
