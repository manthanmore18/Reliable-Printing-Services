import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { ledger } from "@/lib/ledger";
import { bulkStudents } from "./actions";
import SelectAll from "../select-all";
import ConfirmButton from "../confirm-button";

const box = "mt-1 w-full rounded-lg border border-slate-300 bg-white p-2";
const rs = (n: number) => `₹${n.toFixed(2)}`;

export default async function Students({ searchParams }: {
  searchParams: Promise<{ q?: string; deleted?: string; bdone?: string; op?: string; error?: string }>;
}) {
  await requireAdmin();
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().toLowerCase().slice(0, 60);
  const db = supabaseAdmin();
  const { data: students, error } = await db.from("students")
    .select("id, full_name, class_name, roll_number, auth_user_id, custom_rate, blocked_at")
    .order("class_name").order("roll_number").limit(1000);
  if (error) throw error;
  const totals = await ledger(db);

  const list = (students ?? []).filter(s =>
    !q || [s.full_name, s.class_name, s.roll_number].some(v => String(v ?? "").toLowerCase().includes(q)));

  return (
    <>
      <h1 className="mb-4 text-2xl font-bold text-violet-900">Student Database</h1>
      {sp.deleted && <p className="mb-3 text-green-700">Student deleted.</p>}
      {sp.bdone && (
        <p className="mb-3 text-green-700">
          {sp.op === "delete" ? "Deleted" : sp.op === "block" ? "Blocked" : "Unblocked"} {sp.bdone} student{sp.bdone === "1" ? "" : "s"}.
        </p>
      )}
      {sp.error && <p role="alert" className="mb-3 text-red-700">{sp.error}</p>}

      <form method="get" className="mb-5 flex flex-wrap items-end gap-3 rounded-xl border border-violet-100 p-4 shadow-sm">
        <label className="flex-1 text-sm">Search name, class or roll number
          <input name="q" defaultValue={sp.q ?? ""} className={box} /></label>
        <button className="rounded-lg bg-violet-700 px-4 py-2 font-semibold text-white">Search</button>
        <a href="/admin/students" className="text-sm text-violet-700 underline">Clear</a>
      </form>

      {/* Tick students below, then choose an action. The checkboxes belong to this form by id. */}
      <form id="bulk-students" action={bulkStudents} className="mb-4 flex flex-wrap items-center gap-2 rounded-xl bg-violet-50 p-3">
        <span className="mr-2 text-sm font-semibold">Ticked students:</span>
        <button name="op" value="block" className="rounded-lg border border-violet-700 px-3 py-2 text-sm font-semibold text-violet-700">Block</button>
        <button name="op" value="unblock" className="rounded-lg border border-violet-700 px-3 py-2 text-sm font-semibold text-violet-700">Unblock</button>
        <ConfirmButton name="op" value="delete" className="rounded-lg border border-red-300 px-3 py-2 text-sm font-semibold text-red-700"
          message="Delete the ticked students permanently? Their logins, orders, payments and files will be removed.">Delete</ConfirmButton>
        <span className="ml-2"><SelectAll name="ids" /></span>
      </form>

      {list.length === 0 && <p className="text-slate-600">No students match.</p>}
      {list.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-violet-100 shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-violet-50 text-slate-700">
              <tr>
                <th className="p-3"></th>
                <th className="p-3">Name</th><th className="p-3">Class</th><th className="p-3">Roll</th>
                <th className="p-3">Account</th><th className="p-3">Status</th><th className="p-3 text-right">Orders</th>
                <th className="p-3 text-right">Spent</th><th className="p-3 text-right">Due</th>
                <th className="p-3 text-right">Custom price</th><th className="p-3"></th>
              </tr>
            </thead>
            <tbody>
              {list.map(s => {
                const t = totals.get(s.id) ?? { orders: 0, spent: 0, paid: 0, due: 0 };
                return (
                  <tr key={s.id} className="border-b last:border-0">
                    <td className="p-3"><input type="checkbox" name="ids" value={s.id} form="bulk-students" className="h-5 w-5" aria-label="Select student" /></td>
                    <td className="p-3">{s.full_name}</td>
                    <td className="p-3">{s.class_name}</td>
                    <td className="p-3">{s.roll_number}</td>
                    <td className="p-3">{s.auth_user_id ? "Yes" : "No"}</td>
                    <td className="p-3">{s.blocked_at ? <span className="text-red-700">Blocked</span> : "Active"}</td>
                    <td className="p-3 text-right">{t.orders}</td>
                    <td className="p-3 text-right">{rs(t.spent)}</td>
                    <td className={`p-3 text-right ${t.due > 0 ? "font-semibold text-red-700" : ""}`}>{rs(t.due)}</td>
                    <td className="p-3 text-right">{s.custom_rate != null ? `${rs(Number(s.custom_rate))}/sheet` : "—"}</td>
                    <td className="p-3"><Link href={`/admin/students/${s.id}`} className="text-violet-700 underline">Open</Link></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-3 text-xs text-slate-500">Shows up to 1000 students. Cancelled orders are not counted.</p>
    </>
  );
}
