import Stepper from "@/components/stepper";
import { setSpiral } from "./spiral-actions";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { setStatus, setFinalPrice, addPayment, markPaidInFull, resetStudentPin, setCustomRate } from "./actions";

const STATUSES = ["pending", "accepted", "printing", "ready", "completed", "cancelled"];
const ist = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
const box = "mt-1 w-full rounded-lg border border-slate-300 bg-white p-2";
const money = (n: number) => Math.round(n * 100) / 100;
const btn = "rounded-lg bg-violet-700 px-4 py-2 font-semibold text-white";

export default async function OrderDetail({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  await requireAdmin();
  const { id } = await params;
  const { error, saved } = await searchParams;
  const db = supabaseAdmin();

  const { data: order } = await db.from("orders")
    .select("*, students(full_name, class_name, roll_number, auth_user_id, custom_rate)").eq("id", id).maybeSingle();
  if (!order) notFound();
  const { data: files } = await db.from("order_files").select("id, storage_path, original_name, page_count").eq("order_id", id).order("created_at");
  const { data: lines } = await db.from("order_print_options")
    .select("id, option_id, subject_snapshot, title_snapshot, copies, sheets_snapshot").eq("order_id", id);
  const { data: pays } = await db.from("payments").select("id, amount, method, note, created_at").eq("order_id", id).order("created_at");

  // Short-lived links: the PDFs stay private.
  const signed = async (path: string) => (await db.storage.from("order-files").createSignedUrl(path, 600)).data?.signedUrl ?? "";
  const fileLinks = await Promise.all((files ?? []).map(async f => ({ ...f, url: await signed(f.storage_path) })));
  const optIds = (lines ?? []).map(l => l.option_id);
  const { data: optRows } = optIds.length
    ? await db.from("class_print_options").select("id, storage_path").in("id", optIds)
    : { data: [] as { id: string; storage_path: string }[] };
  const optLinks = new Map<string, string>();
  for (const o of optRows ?? []) optLinks.set(o.id, await signed(o.storage_path));

  const st: unknown = order.students;
  const s = (Array.isArray(st) ? st[0] : st) as { full_name: string; class_name: string; roll_number: string; auth_user_id: string | null; custom_rate: number | null } | undefined;
  const estimate = money(Number(order.estimated_price));
  const price = money(Number(order.final_price ?? order.estimated_price));
  const paid = money((pays ?? []).reduce((t, p) => t + Number(p.amount), 0));
  const outstanding = money(Math.max(price - paid, 0));
  const payState = paid === 0 ? "Unpaid" : outstanding === 0 ? "Paid" : "Partially paid";
  const sheetTotal = (lines ?? []).reduce((t, l) => t + l.sheets_snapshot * l.copies, 0) + order.sheets * order.copies;

  return (
    <>
      <Link href="/admin/orders" className="text-sm text-violet-700 underline">← All orders</Link>
      <Link href={`/admin/orders/${id}/print`} className="ml-4 text-sm text-violet-700 underline">Print documents</Link>
      <h1 className="mt-2 mb-1 text-2xl font-bold text-violet-900">Order {order.public_code}</h1>
      <p className="mb-4 text-slate-600">{s?.full_name} · {s?.class_name} · roll {s?.roll_number} · {ist(order.created_at)}</p>
      {saved && <p className="mb-3 text-green-700">Saved.</p>}
      {error && <p role="alert" className="mb-3 text-red-700">{error}</p>}

      <section className="mb-5 rounded-xl border border-violet-100 p-4 shadow-sm">
        <h2 className="font-semibold">Student account</h2>
        {s?.auth_user_id ? (
          <form action={resetStudentPin} className="mt-2 flex flex-wrap items-end gap-2">
            <input type="hidden" name="id" value={id} />
            <label className="text-sm">New PIN (6 to 10 digits)
              <input name="newPin" inputMode="numeric" pattern="[0-9]{6,10}" required className={box} /></label>
            <button className={btn}>Reset PIN</button>
            <p className="w-full text-xs text-slate-500">Give the new PIN to the student privately. Their old PIN stops working.</p>
          </form>
        ) : (
          <p className="mt-2 text-sm text-slate-600">This student hasn't created an account yet.</p>
        )}
      </section>

      <section className="mb-5 rounded-xl border border-violet-100 p-4 shadow-sm">
        <h2 className="font-semibold">Custom price for this student</h2>
        <p className="text-sm text-slate-600">
          {s?.custom_rate != null ? `Custom price: ₹${s.custom_rate} per sheet.` : "No custom price. The standard rate from Website Settings applies."}
        </p>
        <form action={setCustomRate} className="mt-2 flex flex-wrap items-end gap-2">
          <input type="hidden" name="id" value={id} />
          <label className="text-sm">Price per sheet (₹, blank = standard)
            <input name="custom_rate" type="number" min={0.5} max={100} step="0.01" defaultValue={s?.custom_rate ?? ""} className={box} /></label>
          <button className={btn}>Save custom price</button>
          <p className="w-full text-xs text-slate-500">Applies to this student's future orders, including class prints (sheets × this price).</p>
        </form>
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-xl border border-violet-100 p-4 shadow-sm">
          <h2 className="mb-2 font-semibold">What to print</h2>
          {order.description && <p className="mb-2 text-sm">{order.description}</p>}
          <ul className="space-y-1 text-sm">
            {(lines ?? []).map(l => (
              <li key={l.id}>
                {l.subject_snapshot}: {l.title_snapshot} × {l.copies}
                {optLinks.get(l.option_id) && <> · <a href={optLinks.get(l.option_id)} target="_blank" className="text-violet-700 underline">PDF</a></>}
              </li>
            ))}
            {fileLinks.map(f => (
              <li key={f.id}>
                Uploaded: {f.original_name} ({f.page_count} page{f.page_count === 1 ? "" : "s"}) ·{" "}
                <a href={f.url} target="_blank" className="text-violet-700 underline">Open</a>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm">
            Copies: {order.copies} · Sheets per copy: {order.sheets} · Total physical sheets: {sheetTotal}
          </p>
          <form action={setSpiral.bind(null, order.id)} className="text-sm">Spiral bindings (₹25 each)
            <Stepper name="spiral" min={0} max={100} defaultValue={order.spiral_count ?? 0} />
            <button className="mt-2 rounded-lg bg-violet-700 px-3 py-2 text-white">Save binding</button>
          </form>
          <p className="text-sm">Student prefers: {order.payment_preference}</p>
        </section>

        <section className="space-y-5">
          <form action={setStatus} className="rounded-xl border border-violet-100 p-4 shadow-sm">
            <h2 className="mb-2 font-semibold">Status</h2>
            <input type="hidden" name="id" value={id} />
            <div className="flex gap-2">
              <select name="status" defaultValue={order.status} className={box}>
                {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
              <button className={btn}>Save</button>
            </div>
          </form>

          <form action={setFinalPrice} className="rounded-xl border border-violet-100 p-4 shadow-sm">
            <h2 className="mb-1 font-semibold">Price</h2>
            <p className="mb-2 text-sm text-slate-600">Estimate: ₹{estimate}. Leave the final price blank to use the estimate.</p>
            <input type="hidden" name="id" value={id} />
            <div className="flex gap-2">
              <input name="final" type="number" min={0} step="0.01" defaultValue={order.final_price ?? ""} placeholder={String(estimate)} className={box} />
              <button className={btn}>Save price</button>
            </div>
          </form>

          <div className="rounded-xl border border-violet-100 p-4 shadow-sm">
            <h2 className="font-semibold">Payment: {payState}</h2>
            <p className="text-sm">Price ₹{price} · Paid ₹{paid} · Outstanding ₹{outstanding}</p>
            <ul className="mt-2 space-y-1 text-sm">
              {(pays ?? []).map(p => (
                <li key={p.id}>₹{p.amount} · {p.method}{p.note ? ` · ${p.note}` : ""} · {ist(p.created_at)}</li>
              ))}
            </ul>
            {outstanding > 0 && (
              <form action={markPaidInFull} className="mt-4">
                <input type="hidden" name="id" value={id} />
                <button className="rounded-lg border border-violet-700 px-4 py-2 font-semibold text-violet-700">
                  Mark fully paid (online payment received, ₹{outstanding})
                </button>
              </form>
            )}
            {outstanding > 0 && (
              <form action={addPayment} className="mt-4 grid gap-2 sm:grid-cols-2">
                <input type="hidden" name="id" value={id} />
                <label className="text-sm">Amount ₹<input name="amount" type="number" min={1} step="0.01" max={outstanding} defaultValue={outstanding} className={box} /></label>
                <label className="text-sm">Method
                  <select name="method" className={box}><option value="cash">Cash</option><option value="upi">UPI</option></select></label>
                <label className="text-sm sm:col-span-2">Note (optional)<input name="note" maxLength={200} className={box} /></label>
                <button className={`${btn} sm:col-span-2`}>Record payment</button>
              </form>
            )}
          </div>
        </section>
      </div>
    </>
  );
}
