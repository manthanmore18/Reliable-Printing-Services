import { requireAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { ensureTodayReport } from "@/lib/daily-report";

export default async function Dashboard() {
  await requireAdmin();
  await ensureTodayReport().catch(e => console.error("Daily report failed:", e));
  const { data: s, error } = await supabaseAdmin().rpc("dashboard_stats");
  if (error) throw error;
  const cards = [
    ["Orders today", s.orders_today], ["Sheets today", s.sheets_today], ["Order value today", `₹${s.value_today}`],
    ["Collected (all time)", `₹${s.collected}`], ["Outstanding dues", `₹${s.outstanding}`],
    ["Declared advances", `₹${s.declared}`], ["Verified advances", `₹${s.verified}`],
  ];
  const week: { day: string; orders: number }[] = s.week;
  const max = Math.max(1, ...week.map(d => d.orders));
  return (
    <>
      <h1 className="mb-4 text-2xl font-bold text-violet-900">Dashboard</h1>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map(([label, value]) => (
          <div key={label} className="rounded-xl border border-violet-100 p-4 shadow-sm">
            <p className="text-sm text-slate-600">{label}</p><p className="text-2xl font-bold">{value}</p>
          </div>
        ))}
      </div>
      <h2 className="mt-8 mb-3 font-semibold">Orders, last 7 days</h2>
      {week.map(d => (
        <div key={d.day} className="mb-1 flex items-center gap-2 text-sm">
          <span className="w-14">{d.day}</span>
          <span className="h-4 rounded bg-violet-600" style={{ width: `${(d.orders / max) * 60}%` }} />
          {d.orders}
        </div>
      ))}
    </>
  );
}
