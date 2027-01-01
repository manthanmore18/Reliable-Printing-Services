import { requireAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";

const STATUSES = ["pending", "accepted", "printing", "ready", "completed", "cancelled"];
const box = "mt-1 w-full rounded-lg border border-slate-300 bg-white p-2";
const isDate = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");
const isUuid = (v?: string) => (v && /^[0-9a-f-]{36}$/i.test(v) ? v : "");

type Row = {
  option_id: string; subject_snapshot: string; title_snapshot: string; copies: number;
  orders: { order_date: string; status: string; student_id: string };
};

export default async function Demand({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireAdmin();
  const sp = await searchParams;
  const from = isDate(sp.from), to = isDate(sp.to);
  const status = STATUSES.includes(sp.status ?? "") ? (sp.status as string) : "all";
  const subject = (sp.subject ?? "").trim().slice(0, 60);
  const assignment = isUuid(sp.assignment);
  const db = supabaseAdmin();

  const { data: opts, error: optErr } = await db.from("class_print_options").select("id, subject, title").order("subject").order("title");
  if (optErr) throw optErr;
  const subjects = [...new Set((opts ?? []).map(o => o.subject))];

  // Cancelled orders are left out unless the admin picks them explicitly.
  let q = db.from("order_print_options")
    .select("option_id, subject_snapshot, title_snapshot, copies, orders!inner(order_date, status, student_id)");
  if (from) q = q.gte("orders.order_date", from);
  if (to) q = q.lte("orders.order_date", to);
  q = status === "all" ? q.neq("orders.status", "cancelled") : q.eq("orders.status", status);
  if (subject) q = q.eq("subject_snapshot", subject);
  if (assignment) q = q.eq("option_id", assignment);
  const { data, error } = await q;
  if (error) throw error;
  const rows = (data ?? []) as unknown as Row[];

  // Distinct students and total copies per assignment.
  const agg = new Map<string, { subject: string; title: string; students: Set<string>; copies: number }>();
  for (const r of rows) {
    const a = agg.get(r.option_id) ?? { subject: r.subject_snapshot, title: r.title_snapshot, students: new Set<string>(), copies: 0 };
    a.students.add(r.orders.student_id);
    a.copies += r.copies;
    agg.set(r.option_id, a);
  }
  const list = [...agg.values()].sort((x, y) => x.subject.localeCompare(y.subject) || x.title.localeCompare(y.title));
  const totalCopies = list.reduce((t, a) => t + a.copies, 0);
  const totalStudents = new Set(rows.map(r => r.orders.student_id)).size;

  return (
    <>
      <h1 className="mb-4 text-2xl font-bold text-violet-900">Assignment Demand</h1>
      <form method="get" className="mb-6 grid gap-3 rounded-xl border border-violet-100 p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-5">
        <label className="text-sm">From<input type="date" name="from" defaultValue={from} className={box} /></label>
        <label className="text-sm">To<input type="date" name="to" defaultValue={to} className={box} /></label>
        <label className="text-sm">Subject
          <select name="subject" defaultValue={subject} className={box}>
            <option value="">All subjects</option>
            {subjects.map(s => <option key={s} value={s}>{s}</option>)}
          </select></label>
        <label className="text-sm">Assignment
          <select name="assignment" defaultValue={assignment} className={box}>
            <option value="">All assignments</option>
            {(opts ?? []).map(o => <option key={o.id} value={o.id}>{o.subject}: {o.title}</option>)}
          </select></label>
        <label className="text-sm">Order status
          <select name="status" defaultValue={status} className={box}>
            <option value="all">All except cancelled</option>
            {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
          </select></label>
        <div className="flex items-end gap-3 sm:col-span-2 lg:col-span-5">
          <button className="rounded-lg bg-violet-700 px-4 py-2 font-semibold text-white">Apply filters</button>
          <a href="/admin/demand" className="text-sm text-violet-700 underline">Clear</a>
        </div>
      </form>

      {list.length === 0 ? (
        <p className="text-slate-600">No class print orders match these filters.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-violet-100 shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-violet-50 text-slate-700">
              <tr>
                <th className="p-3">Subject</th>
                <th className="p-3">Assignment</th>
                <th className="p-3 text-right">Students</th>
                <th className="p-3 text-right">Total copies</th>
              </tr>
            </thead>
            <tbody>
              {list.map((a, i) => (
                <tr key={i} className="border-b last:border-0">
                  <td className="p-3">{a.subject}</td>
                  <td className="p-3">{a.title}</td>
                  <td className="p-3 text-right">{a.students.size}</td>
                  <td className="p-3 text-right font-semibold">{a.copies}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-violet-50 font-semibold">
              <tr>
                <td className="p-3" colSpan={2}>Total ({list.length} assignments)</td>
                <td className="p-3 text-right">{totalStudents}</td>
                <td className="p-3 text-right">{totalCopies}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      <p className="mt-3 text-xs text-slate-500">Students counts each student once per assignment. Dates use the order date in IST.</p>
    </>
  );
}
