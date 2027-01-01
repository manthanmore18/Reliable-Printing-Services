import { requireAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { markRead, markAllRead, archive, deleteNotification, deleteOrder } from "./actions";
import ConfirmForm from "./confirm-form";

const ist = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });

export default async function Notifications({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await requireAdmin();
  const { error: failure } = await searchParams;
  const db = supabaseAdmin();
  const { data: notes, error } = await db.from("admin_notifications")
    .select("id, order_id, read_at, created_at").is("archived_at", null)
    .order("created_at", { ascending: false }).limit(100);
  if (error) throw error;
  const orderIds = (notes ?? []).map(n => n.order_id);

  const orders = orderIds.length
    ? ((await db.from("orders").select("id, public_code, copies, sheets, estimated_price, students(full_name, class_name, roll_number)")
        .in("id", orderIds)).data ?? [])
    : [];
  const items = orderIds.length
    ? ((await db.from("order_print_options").select("order_id, option_id, title_snapshot, subject_snapshot, copies, sheets_snapshot")
        .in("order_id", orderIds)).data ?? [])
    : [];

  // Short-lived links to each class print's PDF, so the admin can print it.
  const optIds = [...new Set(items.map(i => i.option_id))];
  const optRows = optIds.length
    ? ((await db.from("class_print_options").select("id, storage_path").in("id", optIds)).data ?? [])
    : [];
  const pdfUrl = new Map<string, string>();
  await Promise.all(optRows.map(async o => {
    const r = await db.storage.from("order-files").createSignedUrl(o.storage_path, 600);
    if (r.data) pdfUrl.set(o.id, r.data.signedUrl);
  }));

  const orderMap = new Map(orders.map(o => [o.id, o]));

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold text-violet-900">Notifications</h1>
        <form action={markAllRead}><button className="rounded-lg border px-3 py-1 text-sm">Mark all as read</button></form>
      </div>
      {failure && <p role="alert" className="mb-4 text-red-700">{failure}</p>}
      {(notes ?? []).length === 0 && <p className="text-slate-600">No new class print orders.</p>}
      {(notes ?? []).map(n => {
        const o = orderMap.get(n.order_id);
        // The database returns the linked student as a single record.
        const st: unknown = o?.students;
        const s = (Array.isArray(st) ? st[0] : st) as { full_name: string; class_name: string; roll_number: string } | undefined;
        const lines = items.filter(i => i.order_id === n.order_id);
        const sheetTotal = lines.reduce((t, i) => t + i.sheets_snapshot * i.copies, 0) + (o ? o.sheets * o.copies : 0);
        return (
          <div key={n.id} className={`mb-4 rounded-xl border p-4 shadow-sm ${n.read_at ? "border-violet-100" : "border-violet-400 bg-violet-50"}`}>
            <div className="flex flex-wrap justify-between gap-2">
              <strong>{n.read_at ? "" : "NEW · "}{s?.full_name ?? "Student"} · {o?.public_code}</strong>
              <span className="text-sm text-slate-600">{ist(n.created_at)}</span>
            </div>
            <p className="text-sm">Roll {s?.roll_number} · Class {s?.class_name}</p>
            <ul className="mt-2 space-y-1 text-sm">
              {lines.map((i, k) => (
                <li key={k}>
                  {i.subject_snapshot}: {i.title_snapshot} × {i.copies} copies
                  {pdfUrl.get(i.option_id) && <> · <a href={pdfUrl.get(i.option_id)} target="_blank" className="text-violet-700 underline">PDF</a></>}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-sm">Physical sheets: {sheetTotal} · Estimated total: ₹{o?.estimated_price}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {!n.read_at && (
                <form action={markRead}><input type="hidden" name="id" value={n.id} />
                  <button className="rounded-lg border px-3 py-1 text-sm">Mark as read</button></form>
              )}
              <form action={archive}><input type="hidden" name="id" value={n.id} />
                <button className="rounded-lg border px-3 py-1 text-sm">Archive</button></form>
              <ConfirmForm action={deleteNotification} id={n.id} label="Delete notification"
                message="Delete this notification permanently? The order stays." />
              <ConfirmForm action={deleteOrder} id={n.order_id} label="Delete order"
                message="Delete this order permanently? Its files, class prints and notification will be removed." />
            </div>
          </div>
        );
      })}
    </>
  );
}
