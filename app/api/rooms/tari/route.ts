// Tari answers the latest @Tari mention in a room. Streams the agent steps (NDJSON), then the message.
import { str } from "@/lib/apiInput";
import { sharedRateLimit } from "@/lib/db";
import { userFromHeaders } from "@/lib/identity";
import { runRoomTari } from "@/lib/roomAgent";
import { claimTariMention, postTari, releaseTari } from "@/lib/rooms";
import type { Room } from "@/lib/roomTypes";

export const maxDuration = 60;

export async function POST(req: Request) {
  const user = userFromHeaders(req);
  if (!user) return Response.json({ error: "Sign in (demo) first." }, { status: 401 });
  if (!(await sharedRateLimit(`rooms:tari:${user.key}`, 10, 600))) return Response.json({ error: "Tari needs a short break." }, { status: 429 });
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const code = str(b.code, 6).toUpperCase();
  const claim = await claimTariMention(user, code);
  if (!claim) return Response.json({ error: "Nothing for Tari to answer." }, { status: 409 });

  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (e: unknown) => controller.enqueue(enc.encode(JSON.stringify(e) + "\n"));
      try {
        const out = await runRoomTari(claim.room as unknown as Room, claim.message, claim.recent, send);
        send({ t: "message", message: await postTari(code, out) });
      } catch {
        await releaseTari(code);
        send({ t: "error", text: "I'm a bit overloaded, mention me again in a minute." });
      }
      controller.close();
    },
  });
  return new Response(stream, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" } });
}
