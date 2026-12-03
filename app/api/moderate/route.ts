import { str } from "@/lib/apiInput";
import { moderateText, signTicket } from "@/lib/moderation";

export const maxDuration = 30;

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const text = str(body.text, 1500).trim();
  const tags = Array.isArray(body.tags) ? body.tags.slice(0, 8).map((t) => str(t, 30)) : [];
  if (!text) return Response.json({ error: "Missing text" }, { status: 400 });
  const v = await moderateText(text, "review", tags);
  // The ticket lets /api/data/reviews trust this verdict when the review is saved (points are awarded there).
  return Response.json({ ...v, ticket: signTicket(text, v) });
}
