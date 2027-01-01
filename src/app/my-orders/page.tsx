import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/student";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getShop } from "@/lib/shop";
import { deleteMyOrder } from "./actions";
import ConfirmForm from "./confirm-form";
import { btnPrimary } from "@/lib/ui";

const ist = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
const money = (n: number) => Math.round(n * 100) / 100;
const STATUS: Record<string, string> = {
  pending: "Waiting to be accepted", accepted: "Accepted", printing: "Printing",
  ready: "Ready for collection", completed: "Completed", cancelled: "Cancelled",
};

export default async function MyOrders({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  const user = await currentUser();
  if (!user) redirect("/account");
  const { error, saved } = await searchParams;
  const db = supabaseAdmin();
  const { open } = await getShop();
  const { data: st } = await db.from("students").select("id").eq("auth_user_id", user.id).maybeSingle();
  const orders = st
    ? ((await db.from("orders").select("id, public_code, status, estimated_price, final_price, description, created_at")
        .eq("student_id", st.id).order("created_at", { ascending: false })).data ?? [])
    : [];
  const ids = orders.map(o => o.id);
  const items = ids.length
    ? ((await db.from("order_print_options").select("order_id, title_snapshot, subject_snapshot, copies").in("order_id", ids)).data ?? [])
    : [];
  const pays = ids.length
    ? ((await db.from("payments").select("order_id, amount").in("order_id", ids)).data ?? [])
    : [];

  return (
    <main className="mx-auto max-w-md p-5">
      <h1 className="text-2xl font-bold text-violet-900">My orders</h1>
      <Link href="/new-order" className="mt-3 mb-5 inline-block rounded-xl bg-violet-700 px-6 py-3 font-semibold text-white shadow-sm">New order</Link>
      {saved && <p className="mb-3 text-green-700">Order updated.</p>}
      {error && <p role="alert" className="mb-3 text-red-700">{error}</p>}
      {orders.length === 0 && <p className="text-slate-600">You have no orders yet.</p>}
      {orders.map(o => {
        const lines = items.filter(i => i.order_id === o.id);
        const pending = o.status === "pending";
        const price = money(Number(o.final_price ?? o.estimated_price));
        const paid = money(pays.filter(p => p.order_id === o.id).reduce((t, p) => t + Number(p.amount), 0));
        const due = money(Math.max(price - paid, 0));
        const payText = o.status === "cancelled" ? "" : paid === 0 ? "Unpaid" : due === 0 ? "Paid in full" : "Partly paid";
        return (
          <div key={o.id} className="mb-4 rounded-xl border border-violet-100 p-4 shadow-sm">
            <div className="flex justify-between gap-2">
              <strong>Your order</strong>
              <span className="text-sm">{STATUS[o.status] ?? o.status}</span>
            </div>
            <p className="text-sm text-slate-600">{ist(o.created_at)}</p>
            {o.description && <p className="mt-2 text-sm">{o.description}</p>}
            {lines.map((l, k) => <p key={k} className="text-sm">{l.subject_snapshot}: {l.title_snapshot} × {l.copies}</p>)}
            <p className="mt-2">{o.final_price === null ? "Estimated" : "Final"} price: ₹{price}</p>
            {payText && (
              <p className="text-sm">
                {payText} · Paid ₹{paid} · Due ₹{due}
                {due > 0 && <> · <Link href={`/order/${o.public_code}`} className="text-violet-700 underline">Pay with UPI</Link></>}
              </p>
            )}
            {pending && (
              <div className="mt-3 flex flex-wrap gap-2">
                {open && <Link href={`/my-orders/${o.id}/edit`} className="rounded-lg border px-3 py-1 text-sm">Edit</Link>}
                <ConfirmForm action={deleteMyOrder} id={o.id} label="Delete"
                  message="Delete this order? Its uploaded files will be removed." />
              </div>
            )}
            {pending && !open && <p className="mt-2 text-xs text-slate-500">Orders are closed, so you can only delete this order.</p>}
            {!pending && <p className="mt-2 text-xs text-slate-500">This order is being handled. To change it, contact the shop.</p>}
          </div>
        );
      })}
    </main>
  );
}
