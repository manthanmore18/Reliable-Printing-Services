import "server-only";
import type { supabaseAdmin } from "./supabase-admin";

type Db = ReturnType<typeof supabaseAdmin>;
export type Totals = { orders: number; spent: number; paid: number; due: number };
const money = (n: number) => Math.round(n * 100) / 100;

// Per-student totals, leaving out cancelled orders.
// due = sum over orders of (price - payments), never below zero for each order.
export async function ledger(db: Db, studentId?: string) {
  let q = db.from("orders").select("id, student_id, status, estimated_price, final_price");
  if (studentId) q = q.eq("student_id", studentId);
  const { data: orders } = await q;
  const ids = (orders ?? []).map(o => o.id);
  const pays = ids.length ? ((await db.from("payments").select("order_id, amount").in("order_id", ids)).data ?? []) : [];
  const paid = new Map<string, number>();
  for (const p of pays) paid.set(p.order_id, (paid.get(p.order_id) ?? 0) + Number(p.amount));

  const out = new Map<string, Totals>();
  for (const o of orders ?? []) {
    const t = out.get(o.student_id) ?? { orders: 0, spent: 0, paid: 0, due: 0 };
    if (o.status !== "cancelled") {
      const price = Number(o.final_price ?? o.estimated_price);
      const p = paid.get(o.id) ?? 0;
      t.orders += 1;
      t.spent += price;
      t.paid += p;
      t.due += Math.max(price - p, 0);
    }
    out.set(o.student_id, t);
  }
  for (const t of out.values()) {
    t.spent = money(t.spent); t.paid = money(t.paid); t.due = money(t.due);
  }
  return out;
}
