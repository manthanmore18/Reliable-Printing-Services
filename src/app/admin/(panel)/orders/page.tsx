import { requireAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { deleteOrder, bulkStatus } from "./actions";
import SelectAll from "../select-all";
import ConfirmButton from "../confirm-button";
import ConfirmForm from "./confirm-form";

const STATUSES = ["pending", "accepted", "printing", "ready", "completed", "cancelled"];
const ist = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
const box = "mt-1 w-full rounded-lg border border-slate-300 bg-white p-2";
const bulkBtn = "rounded-lg border border-violet-700 px-3 py-2 text-sm font-semibold text-violet-700";

export default async function Orders({ searchParams }: {
  searchParams: Promise<{ q?: string; status?: string; error?: string; deleted?: string; updated?: string; to?: string; bdel?: string; skipped?: string }>;
}) {
  await requireAdmin();
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().toLowerCase().slice(0, 60);
  const status = STATUSES.includes(sp.status ?? "") ? (sp.status as string) : "";
  const db = supabaseAdmin();

  let query = db.from("orders")
    .select("id, public_code, status, copies, sheets, estimated_price, final_price, created_at, students(full_name, class_name, roll_number)")
    .order("created_at", { ascending: false }).limit(300);
  if (status) query = query.eq("status", status);
  const { data, error } = await query;
  if (error) throw error;

  // Search by name, class, roll number or order ID.
  const orders = (data ?? []).filter(o => {
    if (!q) return true;
    const st: unknown = o.students;
    const s = (Array.isArray(st) ? st[0] : st) as { full_name: string; class_name: string; roll_number: string } | undefined;
    return [o.public_code, s?.full_name, s?.class_name, s?.roll_number].some(v => String(v ?? "").toLowerCase().includes(q));
  });

  return (
    <>
      <h1 className="mb-4 text-2xl font-bold text-violet-900">All Orders</h1>
      <form action="/api/admin/report" method="get" className="mb-5 flex flex-wrap items-end gap-3 rounded-xl border border-violet-100 p-4 shadow-sm">
        <label className="text-sm">Excel report for date
          <input type="date" name="date" required defaultValue={new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Kolkata" })} className={box} /></label>
        <button className="rounded-lg bg-violet-700 px-4 py-2 font-semibold text-white">Download Excel</button>
      </form>

      {sp.deleted && <p className="mb-3 text-green-700">Order deleted.</p>}
      {sp.updated && <p className="mb-3 text-green-700">Updated {sp.updated} order{sp.updated === "1" ? "" : "s"} to {sp.to === "completed" ? "printed" : sp.to}.</p>}
      {sp.bdel && <p className="mb-3 text-green-700">Deleted {sp.bdel} order{sp.bdel === "1" ? "" : "s"}.{sp.skipped && sp.skipped !== "0" ? ` ${sp.skipped} with payments were kept.` : ""}</p>}
      {sp.error && <p role="alert" className="mb-3 text-red-700">{sp.error}</p>}

      <form method="get" className="mb-5 grid gap-3 rounded-xl border border-violet-100 p-4 shadow-sm sm:grid-cols-3">
        <label className="text-sm sm:col-span-2">Search name, class, roll or order ID
          <input name="q" defaultValue={sp.q ?? ""} className={box} /></label>
        <label className="text-sm">Status
          <select name="status" defaultValue={status} className={box}>
            <option value="">All statuses</option>
            {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
          </select></label>
        <div className="flex items-end gap-3 sm:col-span-3">
          <button className="rounded-lg bg-violet-700 px-4 py-2 font-semibold text-white">Apply</button>
          <a href="/admin/orders" className="text-sm text-violet-700 underline">Clear</a>
        </div>
      </form>

      {/* Tick orders below, then choose what to set them to. Checkboxes belong to this form by id. */}
      <form id="bulk" action={bulkStatus} className="mb-4 flex flex-wrap items-center gap-2 rounded-xl bg-violet-50 p-3">
        <input type="hidden" name="q" value={sp.q ?? ""} />
        <input type="hidden" name="filter" value={status} />
        <span className="mr-2 text-sm font-semibold">Ticked orders:</span>
        <button name="status" value="accepted" className={bulkBtn}>Mark accepted</button>
        <button name="status" value="pending" className={bulkBtn}>Mark pending</button>
        <button name="status" value="completed" className={bulkBtn}>Mark printed</button>
        <ConfirmButton name="status" value="delete" className="rounded-lg border border-red-300 px-3 py-2 text-sm font-semibold text-red-700"
          message="Delete the ticked orders? Orders with recorded payments will be kept.">Delete ticked orders</ConfirmButton>
        <span className="ml-2"><SelectAll name="ids" /></span>
      </form>

      {orders.length === 0 && <p className="text-slate-600">No orders match these filters.</p>}
      <div className="space-y-3">
        {orders.map(o => {
          const st: unknown = o.students;
          const s = (Array.isArray(st) ? st[0] : st) as { full_name: string; class_name: string; roll_number: string } | undefined;
          return (
            <div key={o.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-violet-100 p-4 shadow-sm">
              <div className="flex items-start gap-3">
                <input type="checkbox" name="ids" value={o.id} form="bulk" className="mt-1 h-5 w-5" aria-label="Select order" />
                <div className="text-sm">
                  <div><strong>{s?.full_name ?? "Student"}</strong> · {s?.class_name} · roll {s?.roll_number}</div>
                  <div className="text-slate-600">{o.public_code} · {ist(o.created_at)} · {o.status}</div>
                  <div>{o.final_price === null ? "Estimated" : "Final"} price: ₹{o.final_price ?? o.estimated_price}</div>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <a href={`/admin/orders/${o.id}`} className="text-sm text-violet-700 underline">Manage</a>
                <ConfirmForm action={deleteOrder} id={o.id} label="Delete order"
                  message="Delete this order permanently? Its files, class prints and notifications will be removed." />
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
