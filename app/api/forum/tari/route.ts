// Tari answers an @mention in a thread, once. Streams the agent steps (NDJSON) and then the reply.
import { str } from "@/lib/apiInput";
import { sharedRateLimit } from "@/lib/db";
import { claimTari, getThread, releaseTari, saveTariReply } from "@/lib/forum";
import { runForumTari } from "@/lib/forumAgent";
import { TARI_MENTION } from "@/lib/forumTypes";
import { userFromHeaders } from "@/lib/identity";
import type { ChatEvent } from "@/lib/tokens";

export const maxDuration = 60;

type Out = ChatEvent | { t: "reply"; reply: unknown } | { t: "error"; text: string };

export async function POST(req: Request) {
  const user = userFromHeaders(req);
  if (!user) return Response.json({ error: "Sign in (demo) first." }, { status: 401 });
  if (!(await sharedRateLimit(`forum:tari:${user.key}`, 6, 600))) return Response.json({ error: "Tari needs a short break. Try again in a few minutes." }, { status: 429 });
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const postId = str(body.postId, 80);
  const thread = await getThread(postId, user);
  if (!thread) return Response.json({ error: "Not found" }, { status: 404 });
  const mention = [thread.post.text, ...thread.replies.filter((r) => !r.isTari).map((r) => r.text)].reverse().find((t) => TARI_MENTION.test(t));
  if (!mention) return Response.json({ error: "Mention @Tari in the thread first." }, { status: 400 });
  if (!(await claimTari(postId))) return Response.json({ error: "Tari already answered in this thread." }, { status: 409 });

  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (e: Out) => controller.enqueue(enc.encode(JSON.stringify(e) + "\n"));
      try {
        const out = await runForumTari(thread.post, thread.replies, mention, send);
        send({ t: "reply", reply: await saveTariReply(postId, out) });
      } catch {
        await releaseTari(postId); // let them try again
        send({ t: "error", text: "I'm a bit overloaded, try mentioning me again in a minute." });
      }
      controller.close();
    },
  });
  return new Response(stream, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" } });
}
