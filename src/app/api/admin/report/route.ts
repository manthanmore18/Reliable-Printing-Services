import { authClient, isAdmin } from "@/lib/auth";
import { buildReport } from "@/lib/report";

export const dynamic = "force-dynamic";

// Downloads the report for one date, built right now.
export async function GET(req: Request) {
  const { data } = await (await authClient("admin")).auth.getUser();
  if (!isAdmin(data.user?.email)) return new Response("Not allowed.", { status: 401 });
  const date = new URL(req.url).searchParams.get("date") ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return new Response("Choose a valid date.", { status: 400 });
  try {
    const buf = await buildReport(date);
    return new Response(new Uint8Array(buf), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="Daily_Print_Orders_${date}.xlsx"`,
      },
    });
  } catch (err) {
    console.error("Report failed:", err);
    return new Response("Could not build the report.", { status: 500 });
  }
}
