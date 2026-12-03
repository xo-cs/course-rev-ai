// GET /api/ics?s=courseId:section,courseId:section&start=YYYY-MM-DD&weeks=16
// Stateless .ics download (the sections live in the URL; nothing is stored).
import { classEvents, nextMonday, toIcs } from "@/lib/ics";
import { clientIp, rateLimit } from "@/lib/rateLimit";

export async function GET(req: Request) {
  if (!rateLimit(`ics:${clientIp(req)}`, 30, 60_000).ok) return new Response("Too many requests", { status: 429 });
  const url = new URL(req.url);
  const sections = (url.searchParams.get("s") ?? "")
    .split(",")
    .slice(0, 12)
    .map((x) => {
      const i = x.lastIndexOf(":");
      return { courseId: x.slice(0, i).trim(), section: x.slice(i + 1).trim() };
    })
    .filter((x) => x.courseId && x.section);
  const start = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get("start") ?? "") ? url.searchParams.get("start")! : nextMonday();
  const weeks = Math.min(20, Math.max(1, Number(url.searchParams.get("weeks")) || 16));
  const { events } = classEvents(sections, start, weeks);
  if (!events.length) return new Response("No schedulable sections in ?s=", { status: 400 });
  return new Response(toIcs(events), {
    headers: {
      "content-type": "text/calendar; charset=utf-8",
      "content-disposition": 'attachment; filename="courserevai-semester.ics"',
      "cache-control": "no-store",
    },
  });
}
