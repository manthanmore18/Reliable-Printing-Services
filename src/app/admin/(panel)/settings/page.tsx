import { requireAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getShop } from "@/lib/shop";
import { setOrdering, saveSchedule, saveUpi } from "./actions";

const box = "mt-1 w-full rounded-lg border border-slate-300 bg-white p-2";
const btn = "rounded-lg bg-violet-700 px-4 py-2 font-semibold text-white";
const ist = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });

export default async function Settings({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  await requireAdmin();
  const { saved, error } = await searchParams;
  const db = supabaseAdmin();
  const { data: s } = await db.from("settings")
    .select("rate, closing_time, override, override_until, upi_id, upi_name").eq("id", 1).single();
  if (!s) throw new Error("The settings row is missing. Run the setup SQL again.");
  const { open } = await getShop();

  const manual = s.override !== "auto" && (!s.override_until || new Date(s.override_until) > new Date());
  const closingShort = String(s.closing_time).slice(0, 5);
  const status = manual
    ? s.override === "open"
      ? `Open, set manually${s.override_until ? ` until ${ist(s.override_until)}` : " (until you change it)"}`
      : "Closed, set manually (until you change it)"
    : `Automatic: closes at ${closingShort} IST each day and reopens the next day`;

  return (
    <>
      <h1 className="mb-4 text-2xl font-bold text-violet-900">Website Settings</h1>
      {saved && <p className="mb-3 text-green-700">Saved.</p>}
      {error && <p role="alert" className="mb-3 text-red-700">{error}</p>}

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="space-y-4 rounded-xl border border-violet-100 p-4 shadow-sm">
          <h2 className="font-semibold">Ordering</h2>
          <p className="text-sm">
            Students can order right now: <strong>{open ? "Yes" : "No"}</strong>
          </p>
          <p className="text-sm text-slate-600">{status}</p>

          <form action={setOrdering}>
            <input type="hidden" name="mode" value="closed" />
            <button className="rounded-lg border border-red-300 px-4 py-2 font-semibold text-red-700">Close orders now</button>
          </form>

          <form action={setOrdering} className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="mode" value="open" />
            <label className="text-sm">Open until (IST, optional)
              <input type="datetime-local" name="until" className={box} /></label>
            <button className={btn}>Open orders</button>
            <p className="w-full text-xs text-slate-500">Leave the time empty to keep orders open until you close them.</p>
          </form>

          <form action={setOrdering}>
            <input type="hidden" name="mode" value="auto" />
            <button className="rounded-lg border border-violet-700 px-4 py-2 font-semibold text-violet-700">Back to automatic schedule</button>
          </form>
        </section>

        <section className="space-y-4 rounded-xl border border-violet-100 p-4 shadow-sm">
          <h2 className="font-semibold">Schedule and price</h2>
          <form action={saveSchedule} className="space-y-3">
            <label className="block text-sm">Automatic closing time (IST)
              <input type="time" name="closing_time" required defaultValue={closingShort} className={box} /></label>
            <label className="block text-sm">Price per sheet (₹)
              <input type="number" name="rate" min={0.5} max={100} step="0.01" required defaultValue={Number(s.rate)} className={box} /></label>
            <p className="text-xs text-slate-500">The new price applies to orders placed from now on. Existing orders keep their price.</p>
            <button className={btn}>Save</button>
          </form>
        </section>

        <section className="space-y-4 rounded-xl border border-violet-100 p-4 shadow-sm lg:col-span-2">
          <h2 className="font-semibold">Payment QR (UPI)</h2>
          <form action={saveUpi} className="grid max-w-xl gap-3 sm:grid-cols-2">
            <label className="block text-sm">UPI ID<input name="upi_id" required defaultValue={s.upi_id ?? ""} placeholder="name@bank" className={box} /></label>
            <label className="block text-sm">Name shown to payers<input name="upi_name" required maxLength={60} defaultValue={s.upi_name ?? ""} className={box} /></label>
            <div className="sm:col-span-2"><button className={btn}>Save UPI details</button></div>
          </form>
        </section>
      </div>
    </>
  );
}
