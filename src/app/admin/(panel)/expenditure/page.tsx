import { requireAdmin } from "@/lib/auth";
import { getCosts, SHEETS_PER_REAM } from "@/lib/costs";
import { addPaper, addToner } from "./actions";

const box = "mt-1 w-full rounded-lg border border-slate-300 bg-white p-2";
const btn = "rounded-xl bg-violet-700 px-4 py-2 font-semibold text-white";
const rs = (n: number) => `₹${n.toFixed(2)}`;

export default async function Expenditure({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  await requireAdmin();
  const { saved, error } = await searchParams;
  const c = await getCosts();
  const t = c.today;
  const profitLabel = t.profit >= 0 ? "Profit" : "Loss";

  return (
    <>
      <h1 className="mb-4 text-2xl font-bold text-violet-900">Expenditure</h1>
      {saved && <p className="mb-3 text-green-700">Saved.</p>}
      {error && <p role="alert" className="mb-3 text-red-700">{error}</p>}

      {/* Today: two separate sections */}
      <div className="mb-8 grid gap-5 lg:grid-cols-2">
        <section className="space-y-2 rounded-xl border border-violet-100 p-5 shadow-sm">
          <h2 className="text-lg font-semibold">Expenditure today ({t.date})</h2>
          <p>Paper bought: <strong>{rs(t.paidPaper)}</strong></p>
          <p>Toner refilled: <strong>{rs(t.paidToner)}</strong></p>
          <p className="border-t pt-2">Total spent today: <strong>{rs(t.spent)}</strong></p>
        </section>
        <section className="space-y-2 rounded-xl border border-violet-100 p-5 shadow-sm">
          <h2 className="text-lg font-semibold">{profitLabel} today</h2>
          <p>Earned from orders placed today: <strong>{rs(t.earned)}</strong></p>
          <p>Cost of {t.sheets} sheets (paper + toner): <strong>{rs(t.cost)}</strong></p>
          <p className={`border-t pt-2 text-lg font-bold ${t.profit >= 0 ? "text-green-700" : "text-red-700"}`}>
            {profitLabel}: {rs(Math.abs(t.profit))}
          </p>
          <p className="text-sm text-slate-600">
            Sale price per sheet today: {rs(t.salePerSheet)} · cost per sheet: {rs(c.costPerSheet)}
          </p>
        </section>
      </div>

      {/* Paper stock and cost */}
      <div className="mb-8 grid gap-5 lg:grid-cols-2">
        <section className="space-y-2 rounded-xl border border-violet-100 p-5 shadow-sm">
          <h2 className="text-lg font-semibold">Paper</h2>
          <p>Stock left: <strong>{c.stockSheets} sheets</strong> ({(c.stockSheets / SHEETS_PER_REAM).toFixed(1)} reams)</p>
          <p>Sheets printed so far: {c.printedTotal}</p>
          <p>Cost per sheet: <strong>{rs(c.paperPerSheet)}</strong> ({c.reams} reams bought for {rs(c.paperCost)})</p>
          {c.lowStock && <p className="rounded-lg bg-red-50 p-2 text-sm text-red-700">Paper is running low. Buy another ream.</p>}
          <p className="text-xs text-slate-500">Stock goes down automatically when an order is marked printing, ready or completed.</p>
          <form action={addPaper} className="mt-3 grid gap-2 sm:grid-cols-2">
            <label className="text-sm">Reams bought (500 sheets each)<input name="reams" type="number" min={1} max={1000} required className={box} /></label>
            <label className="text-sm">Total price paid (₹)<input name="total_cost" type="number" min={0} step="0.01" required className={box} /></label>
            <label className="text-sm sm:col-span-2">Note (optional)<input name="note" maxLength={200} className={box} /></label>
            <button className={`${btn} sm:col-span-2`}>Record paper purchase</button>
          </form>
        </section>

        {/* Toner */}
        <section className="space-y-2 rounded-xl border border-violet-100 p-5 shadow-sm">
          <h2 className="text-lg font-semibold">Toner</h2>
          <p>Cost per sheet: <strong>{rs(c.tonerPerSheet)}</strong> (average over {c.recentRefills} refill{c.recentRefills === 1 ? "" : "s"})</p>
          {c.lastRefill ? (
            <p>Last refill {c.lastRefill.refilled_on}: {c.printedSinceRefill} of about {c.lastRefill.yield_sheets} sheets used since.</p>
          ) : (
            <p className="text-sm text-slate-600">No refill recorded yet.</p>
          )}
          {c.tonerMayBeEmpty && (
            <p className="rounded-lg bg-amber-50 p-2 text-sm text-amber-800">
              Did the toner get empty? If yes, record the refill below.
            </p>
          )}
          <form action={addToner} className="mt-3 space-y-3">
            <p className="text-sm font-semibold">Toner got empty and was refilled for:</p>
            <div className="flex flex-wrap gap-2">
              <button name="amount" value="250" className={btn}>₹250</button>
              <button name="amount" value="500" className={btn}>₹500</button>
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              <label className="text-sm">Custom amount (₹)<input name="custom" type="number" min={0} step="0.01" className={box} /></label>
              <label className="text-sm">Sheets one toner prints<input name="yield_sheets" type="number" min={100} max={20000} defaultValue={1600} required className={box} /></label>
              <div className="flex items-end"><button name="amount" value="custom" className={btn}>Save custom amount</button></div>
            </div>
          </form>
        </section>
      </div>

      <section className="rounded-xl border border-violet-100 p-5 text-sm shadow-sm">
        <h2 className="mb-2 text-lg font-semibold">All time</h2>
        <p>Paper bought: {c.reams} reams · {rs(c.paperCost)}. Toner bought: {rs(c.tonerSpent)}.</p>
      </section>
    </>
  );
}
