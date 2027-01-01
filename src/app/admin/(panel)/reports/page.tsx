import { requireAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { generateReport } from "./actions";

const box = "mt-1 rounded-lg border border-slate-300 bg-white p-2";
const ist = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });

export default async function Reports({ searchParams }: { searchParams: Promise<{ made?: string; error?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const db = supabaseAdmin();
  const { data: rows, error } = await db.from("daily_reports")
    .select("report_date, storage_path, updated_at").order("report_date", { ascending: false }).limit(120);
  if (error) throw error;
  const links = await Promise.all((rows ?? []).map(r =>
    db.storage.from("reports").createSignedUrl(r.storage_path, 600, { download: `Daily_Print_Orders_${r.report_date}.xlsx` })
      .then(x => x.data?.signedUrl ?? "")));

  return (
    <>
      <h1 className="mb-4 text-2xl font-bold text-violet-900">Daily Reports</h1>
      <p className="mb-4 text-sm text-slate-600">
        A report is saved automatically at closing time each day, and refreshed if orders or prices change afterwards.
        Each date keeps its own file.
      </p>
      {sp.made && <p className="mb-3 text-green-700">Report for {sp.made} saved.</p>}
      {sp.error && <p role="alert" className="mb-3 text-red-700">{sp.error}</p>}

      <form action={generateReport} className="mb-6 flex flex-wrap items-end gap-3 rounded-xl border border-violet-100 p-4 shadow-sm">
        <label className="text-sm">Make or refresh the report for
          <input type="date" name="date" required defaultValue={new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Kolkata" })} className={box} /></label>
        <button className="rounded-lg bg-violet-700 px-4 py-2 font-semibold text-white">Save report</button>
      </form>

      {(rows ?? []).length === 0 && <p className="text-slate-600">No saved reports yet.</p>}
      <div className="space-y-2">
        {(rows ?? []).map((r, i) => (
          <div key={r.report_date} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-violet-100 p-4 shadow-sm">
            <span className="text-sm"><strong>{r.report_date}</strong> · last saved {ist(r.updated_at)}</span>
            {links[i] && <a href={links[i]} className="rounded-lg border border-violet-700 px-3 py-1 text-sm font-semibold text-violet-700">Download Excel</a>}
          </div>
        ))}
      </div>
    </>
  );
}
