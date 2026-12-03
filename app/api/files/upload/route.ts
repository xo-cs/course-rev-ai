// Presigned uploads to the private Blob store (images + PDFs, max 5MB). The browser PUTs straight to
// Blob, so 5MB works despite the 4.5MB Function body limit. Signed only for a signed-in demo user and
// only for paths they may write: forum/<draft>/<name> (images) or rooms/<CODE>/<name> of a room they're in.
// The file only appears after the app registers (and moderates) it; reads go through /api/files/*.
import { issueSignedToken } from "@vercel/blob";
import { handleUploadPresigned, type HandleUploadPresignedBody } from "@vercel/blob/client";
import { sharedRateLimit } from "@/lib/db";
import { allowedPath, FILE_TYPES, filesConfigured, IMAGE_TYPES, MAX_FILE_BYTES } from "@/lib/files";
import { userFromHeaders } from "@/lib/identity";
import { isRoomMember } from "@/lib/rooms";

export async function POST(req: Request) {
  if (!filesConfigured()) return Response.json({ error: "File storage is not connected yet." }, { status: 503 });
  const user = userFromHeaders(req);
  if (!user) return Response.json({ error: "Sign in (demo) to upload." }, { status: 401 });
  if (!(await sharedRateLimit(`upload:${user.key}`, 20, 600))) return Response.json({ error: "Too many uploads. Try again in a few minutes." }, { status: 429 });
  const body = (await req.json()) as HandleUploadPresignedBody;
  try {
    const json = await handleUploadPresigned({
      body,
      request: req,
      getSignedToken: async (pathname) => {
        if (!allowedPath(pathname)) throw new Error("Invalid upload path");
        const room = pathname.match(/^rooms\/([A-Z0-9]{6})\//)?.[1];
        if (room && !(await isRoomMember(user, room))) throw new Error("This room is closed, or you are not a member.");
        const allowedContentTypes = room ? FILE_TYPES : IMAGE_TYPES;
        const validUntil = Date.now() + 10 * 60_000;
        const token = await issueSignedToken({ pathname, operations: ["put"], allowedContentTypes, maximumSizeInBytes: MAX_FILE_BYTES, validUntil });
        return { token, urlOptions: { allowedContentTypes, maximumSizeInBytes: MAX_FILE_BYTES, addRandomSuffix: false, validUntil } };
      },
    });
    return Response.json(json);
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}
