import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { ledger } from "@/lib/ledger";
import { setStudentRate, setStudentPin, blockStudent, deleteStudent } from "../actions";
import ConfirmForm from "../confirm-form";
import AdvanceSection from "./advance-section";

const box = "mt-1 w-full rounded-lg border border-slate-300 bg-white p-2";
const btn = "rounded-lg bg-violet-700 px-4 py-2 font-semibold text-white";
const rs = (n: number) => `₹${n.toFixed(2)}`;
const ist = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });

export default async function StudentProfile({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string; error?: string; link?: string }>;
}) {
  await requireAdmin();
  const { id } = await params;
  const { saved, error, link } = await searchParams;
  const db = supabaseAdmin();
  const { data: st } = await db.from("students")
    .select("id, full_name, class_name, roll_number, email, auth_user_id, custom_rate, created_at, blocked_at")
    .eq("id", id).maybeSingle();
  if (!st) notFound();
  const t = (await ledger(db, id)).get(id) ?? { orders: 0, spent: 0, paid: 0, due: 0 };
  const { data: orders } = await db.from("orders")
    .select("id, public_code, status, estimated_price, final_price, created_at")
    .eq("student_id", id).order("created_at", { ascending: false });

  return (
    <>
      <Link href="/admin/students" className="text-sm text-violet-700 underline">← All students</Link>
      <h1 className="mt-2 mb-1 text-2xl font-bold text-violet-900">{st.full_name}</h1>
      <p className="mb-4 text-slate-600">
        {st.class_name} · roll {st.roll_number}{st.email ? ` · ${st.email}` : ""} · joined {ist(st.created_at)}
      </p>
      {saved && <p className="mb-3 text-green-700">Saved.</p>}
      {error && <p role="alert" className="mb-3 text-red-700">{error}</p>}

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[["Orders", String(t.orders)], ["Total spent", rs(t.spent)], ["Paid", rs(t.paid)], ["Outstanding dues", rs(t.due)]].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-violet-100 p-4 shadow-sm">
            <p className="text-sm text-slate-600">{label}</p><p className="text-2xl font-bold">{value}</p>
          </div>
        ))}
      </div>

      <section className="mb-5 rounded-xl border border-violet-100 p-4 shadow-sm">
        <h2 className="font-semibold">Block or delete</h2>
        {st.blocked_at && (
          <p className="mt-1 text-sm text-red-700">Blocked since {ist(st.blocked_at)}. They can't log in or place orders.</p>
        )}
        <div className="mt-3 flex flex-wrap gap-3">
          <form action={blockStudent}>
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="block" value={st.blocked_at ? "false" : "true"} />
            <button className="rounded-lg border border-violet-700 px-4 py-2 font-semibold text-violet-700">
              {st.blocked_at ? "Unblock student" : "Block student"}
            </button>
          </form>
          <ConfirmForm action={deleteStudent} id={id} label="Delete whole student"
            message={`Delete ${st.full_name} permanently? This removes their login, all their orders, uploaded files and notifications.${t.paid > 0 ? ` It also removes ₹${t.paid.toFixed(2)} of recorded payments.` : ""} This cannot be undone.`} />
        </div>
      </section>

      <AdvanceSection studentId={id} link={link} />

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="space-y-4 rounded-xl border border-violet-100 p-4 shadow-sm">
          <h2 className="font-semibold">Account</h2>
          {st.auth_user_id ? (
            <>
            <form action={setStudentPin} className="flex flex-wrap items-end gap-2">
              <input type="hidden" name="id" value={id} />
              <label className="text-sm">New PIN (6 to 10 digits)
                <input name="newPin" inputMode="numeric" pattern="[0-9]{6,10}" required className={box} /></label>
              <button className={btn}>Reset PIN</button>
              <p className="w-full text-xs text-slate-500">Give the new PIN to the student privately. Their old PIN stops working.</p>
            </form>
            </>
          ) : (
            <p className="text-sm text-slate-600">This student hasn't created an account yet.</p>
          )}
        </section>

        <section className="space-y-4 rounded-xl border border-violet-100 p-4 shadow-sm">
          <h2 className="font-semibold">Custom price</h2>
          <p className="text-sm text-slate-600">
            {st.custom_rate != null ? `Custom price: ${rs(Number(st.custom_rate))} per sheet.` : "No custom price. The standard rate applies."}
          </p>
          <form action={setStudentRate} className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="id" value={id} />
            <label className="text-sm">Price per sheet (₹, blank = standard)
              <input name="custom_rate" type="number" min={0.5} max={100} step="0.01" defaultValue={st.custom_rate ?? ""} className={box} /></label>
            <button className={btn}>Save</button>
          </form>
        </section>
      </div>

      <section className="mt-5 rounded-xl border border-violet-100 p-4 shadow-sm">
        <h2 className="mb-3 font-semibold">Orders</h2>
        {(orders ?? []).length === 0 && <p className="text-sm text-slate-600">No orders yet.</p>}
        <ul className="space-y-2 text-sm">
          {(orders ?? []).map(o => (
            <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 border-b pb-2 last:border-0">
              <span>{o.public_code} · {ist(o.created_at)} · {o.status} · ₹{Number(o.final_price ?? o.estimated_price).toFixed(2)}</span>
              <Link href={`/admin/orders/${o.id}`} className="text-violet-700 underline">Open order</Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
