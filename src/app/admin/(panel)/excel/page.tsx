import { requireAdmin } from "@/lib/auth";

const box = "mt-1 w-full rounded-lg border border-slate-300 bg-white p-2";

export default async function ExcelPrint() {
  await requireAdmin();
  return (
    <>
      <h1 className="mb-4 text-2xl font-bold text-violet-900">Excel print</h1>
      <form action="/api/admin/report" method="get" className="mb-5 flex flex-wrap items-end gap-3 rounded-xl border border-violet-100 p-4 shadow-sm">
        <label className="text-sm">Excel report for date
          <input type="date" name="date" required defaultValue={new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Kolkata" })} className={box} /></label>
        <button className="rounded-lg bg-violet-700 px-4 py-2 font-semibold text-white">Download Excel</button>
      </form>
    </>
  );
}
