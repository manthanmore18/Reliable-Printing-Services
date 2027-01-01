import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { DUES_LIMIT } from "@/lib/students";
import { markPaid } from "./actions";
import SelectAll from "../select-all";
import ConfirmButton from "../confirm-button";

const box = "mt-1 w-full rounded-lg border border-slate-300 bg-white p-2";
const money = (n: number) => Math.round(n * 100) / 100;
const rs = (n: number) => `₹${n.toFixed(2)}`;

type Line = { id: string; code: string; status: string; price: number; paid: number; due: number };
type Person = { id: string; name: string; cls: string; roll: string; price: number; paid: number; due: number; orders: Line[] };

export default async function Dues({ searchParams }: {
  searchParams: Promise<{ q?: string; paid?: string; error?: string }>;
}) {
  await requireAdmin();
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().toLowerCase().slice(0, 60);
  const db = supabaseAdmin();

  const { data: orders, error } = await db.from("orders")
    .select("id, public_code, status, student_id, estimated_price, final_price, students(full_name, class_name, roll_number)")
    .neq("status", "cancelled");
  if (error) throw error;
  const ids = (orders ?? []).map(o => o.id);
  const pays = ids.length ? ((await db.from("payments").select("order_id, amount").in("order_id", ids)).data ?? []) : [];
  const paid = new Map<string, number>();
  for (const p of pays) paid.set(p.order_id, (paid.get(p.order_id) ?? 0) + Number(p.amount));

  const people = new Map<string, Person>();
  for (const o of orders ?? []) {
    const st: unknown = o.students;
    const s = (Array.isArray(st) ? st[0] : st) as { full_name: string; class_name: string; roll_number: string } | undefined;
    const price = money(Number(o.final_price ?? o.estimated_price));
    const p = money(paid.get(o.id) ?? 0);
    const due = money(Math.max(price - p, 0));
    const person = people.get(o.student_id) ?? {
      id: o.student_id, name: s?.full_name ?? "Student", cls: s?.class_name ?? "", roll: s?.roll_number ?? "",
      price: 0, paid: 0, due: 0, orders: [] as Line[],
    };
    person.price = money(person.price + price);
    person.paid = money(person.paid + p);
    person.due = money(person.due + due);
    if (due > 0) person.orders.push({ id: o.id, code: o.public_code, status: o.status, price, paid: p, due });
    people.set(o.student_id, person);
  }

  const owing = [...people.values()]
    .filter(p => p.due > 0)
    .filter(p => !q || [p.name, p.cls, p.roll, ...p.orders.map(o => o.code)].some(v => String(v).toLowerCase().includes(q)))
    .sort((a, b) => b.due - a.due);
  const total = money(owing.reduce((t, p) => t + p.due, 0));

  return (
    <>
      <h1 className="mb-4 text-2xl font-bold text-violet-900">Outstanding Dues</h1>
      {sp.paid && <p className="mb-3 text-green-700">Recorded {sp.paid} payment{sp.paid === "1" ? "" : "s"}.</p>}
      {sp.error && <p role="alert" className="mb-3 text-red-700">{sp.error}</p>}
      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-violet-100 p-4 shadow-sm"><p className="text-sm text-slate-600">Students owing</p><p className="text-2xl font-bold">{owing.length}</p></div>
        <div className="rounded-xl border border-violet-100 p-4 shadow-sm"><p className="text-sm text-slate-600">Total outstanding</p><p className="text-2xl font-bold">{rs(total)}</p></div>
        <div className="rounded-xl border border-violet-100 p-4 shadow-sm"><p className="text-sm text-slate-600">Ordering blocked above</p><p className="text-2xl font-bold">{rs(DUES_LIMIT)}</p></div>
      </div>

      <form method="get" className="mb-5 flex flex-wrap items-end gap-3 rounded-xl border border-violet-100 p-4 shadow-sm">
        <label className="flex-1 text-sm">Search name, class, roll or order ID
          <input name="q" defaultValue={sp.q ?? ""} className={box} /></label>
        <button className="rounded-lg bg-violet-700 px-4 py-2 font-semibold text-white">Search</button>
        <a href="/admin/dues" className="text-sm text-violet-700 underline">Clear</a>
      </form>

      {/* Tick students below, then record what they have paid. The checkboxes belong to this form by id. */}
      <form id="bulk-dues" action={markPaid} className="mb-4 flex flex-wrap items-end gap-3 rounded-xl bg-violet-50 p-3">
        <span className="text-sm font-semibold">Ticked students:</span>
        <label className="text-sm">Received by
          <select name="method" defaultValue="cash" className={box}><option value="cash">Cash</option><option value="upi">UPI</option></select></label>
        <label className="text-sm">Note (optional)<input name="note" maxLength={200} className={box} /></label>
        <ConfirmButton className="rounded-lg bg-violet-700 px-4 py-2 font-semibold text-white"
          message="Record the full outstanding amount as paid for the ticked students?">Mark as paid</ConfirmButton>
        <SelectAll name="ids" />
      </form>

      {owing.length === 0 && <p className="text-slate-600">No outstanding dues.</p>}
      <div className="space-y-3">
        {owing.map(p => (
          <div key={p.id} className="rounded-xl border border-violet-100 p-4 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <label className="flex items-start gap-3">
                <input type="checkbox" name="ids" value={p.id} form="bulk-dues" className="mt-1 h-5 w-5" aria-label={`Select ${p.name}`} />
                <span>
                  <strong>{p.name}</strong> <span className="text-sm text-slate-600">· {p.cls} · roll {p.roll}</span>
                  {p.due > DUES_LIMIT && <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700">Ordering blocked</span>}
                </span>
              </label>
              <Link href={`/admin/students/${p.id}`} className="text-sm text-violet-700 underline">Student profile</Link>
            </div>
            <p className="mt-1 text-sm">
              Orders price {rs(p.price)} · Paid {rs(p.paid)} · <strong className="text-red-700">Outstanding {rs(p.due)}</strong>
              {p.paid === 0 ? " · Unpaid" : " · Partly paid"}
            </p>
            <ul className="mt-2 space-y-1 text-sm">
              {p.orders.map(o => (
                <li key={o.id} className="flex flex-wrap justify-between gap-2">
                  <span>{o.code} · {o.status} · price {rs(o.price)} · paid {rs(o.paid)} · due {rs(o.due)}</span>
                  <Link href={`/admin/orders/${o.id}`} className="text-violet-700 underline">Open order</Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </>
  );
}
