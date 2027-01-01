import "server-only";
import { classKey } from "./classes";
import type { supabaseAdmin } from "./supabase-admin";

type Db = ReturnType<typeof supabaseAdmin>;

// Students with more unpaid dues than this can't place new orders.
export const DUES_LIMIT = 50;
const money = (n: number) => Math.round(n * 100) / 100;

// Finds a student by class and roll number. "FY IT B2", "fyitb2" and "FY-IT-B2" all match the same record,
// so spelling the class differently can't create a second record.
export async function findStudent(db: Db, cls: string, roll: string) {
  const clsKey = classKey(cls), rollKey = classKey(roll);
  if (!clsKey || !rollKey) return null;
  const { data } = await db.from("students")
    .select("id, full_name, class_name, roll_number, auth_user_id")
    .ilike("roll_number", `%${rollKey}%`);
  return (data ?? []).find(s => classKey(s.class_name) === clsKey && classKey(s.roll_number) === rollKey) ?? null;
}

// Unpaid amount across all of a student's orders, except cancelled ones.
export async function studentDues(db: Db, studentId: string) {
  const { data: orders } = await db.from("orders")
    .select("id, final_price, estimated_price").eq("student_id", studentId).neq("status", "cancelled");
  if (!orders?.length) return 0;
  const { data: pays } = await db.from("payments").select("order_id, amount").in("order_id", orders.map(o => o.id));
  const paid = new Map<string, number>();
  for (const p of pays ?? []) paid.set(p.order_id, (paid.get(p.order_id) ?? 0) + Number(p.amount));
  return money(orders.reduce(
    (t, o) => t + Math.max(Number(o.final_price ?? o.estimated_price) - (paid.get(o.id) ?? 0), 0), 0));
}
