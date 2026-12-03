import { str } from "@/lib/apiInput";
import { getThread } from "@/lib/forum";
import { userFromHeaders } from "@/lib/identity";

export async function GET(req: Request) {
  const id = str(new URL(req.url).searchParams.get("id"), 80);
  const t = id ? await getThread(id, userFromHeaders(req)) : null;
  if (!t) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json(t, { headers: { "cache-control": "no-store" } });
}
