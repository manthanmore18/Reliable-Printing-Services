import { storeReport, istToday } from "@/lib/daily-report";

export const dynamic = "force-dynamic";

// Called once a day at closing time by Vercel Cron. Needs CRON_SECRET in the environment.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`)
    return new Response("Not allowed.", { status: 401 });
  const path = await storeReport(istToday());
  return Response.json({ ok: true, path });
}
