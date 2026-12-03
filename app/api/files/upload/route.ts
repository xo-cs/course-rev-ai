// Client-upload token route for Vercel Blob (images + PDFs, max 5MB). The browser uploads directly
// to Blob; the file only appears in a post/room after the app registers (and moderates) it.
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { sharedRateLimit } from "@/lib/db";
import { allowedPath, BLOB_ACCESS, FILE_TYPES, filesConfigured, IMAGE_TYPES, MAX_FILE_BYTES } from "@/lib/files";
import { userFromHeaders } from "@/lib/identity";

export async function POST(req: Request) {
  if (!filesConfigured()) return Response.json({ error: "File storage is not connected yet." }, { status: 503 });
  const user = userFromHeaders(req);
  if (!user) return Response.json({ error: "Sign in (demo) to upload." }, { status: 401 });
  if (!(await sharedRateLimit(`upload:${user.key}`, 20, 600))) return Response.json({ error: "Too many uploads. Try again in a few minutes." }, { status: 429 });
  const body = (await req.json()) as HandleUploadBody;
  try {
    const json = await handleUpload({
      body,
      request: req,
      onBeforeGenerateToken: async (pathname) => {
        if (!allowedPath(pathname)) throw new Error("Invalid upload path");
        return {
          allowedContentTypes: pathname.startsWith("forum/") ? IMAGE_TYPES : FILE_TYPES,
          maximumSizeInBytes: MAX_FILE_BYTES,
          addRandomSuffix: true,
          access: BLOB_ACCESS,
        };
      },
      onUploadCompleted: async () => {
        /* registration happens via the room / forum API (moderation first) */
      },
    });
    return Response.json(json);
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}
