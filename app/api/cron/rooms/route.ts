// Daily (vercel.json cron): archive rooms past their end date, delete files 7 days after archiving.
import { sweepRooms } from "@/lib/rooms";

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) return Response.json({ error: "Unauthorized" }, { status: 401 });
  return Response.json({ checked: await sweepRooms() });
}
