"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";

const money = (n: number) => Math.round(n * 100) / 100;
const UUID = /^[0-9a-f-]{36}$/i;

// Records the full amount still owed on every order of the ticked students, as received.
export async function markPaid(f: FormData) {
  await requireAdmin();
  const method = String(f.get("method"));
  const note = String(f.get("note") ?? "").trim().slice(0, 200);
  const ids = f.getAll("ids").map(String).filter(id => UUID.test(id));
  if (method !== "cash" && method !== "upi") redirect("/admin/dues?error=" + encodeURIComponent("Choose cash or UPI."));
  if (!ids.length) redirect("/admin/dues?error=" + encodeURIComponent("Tick at least one student first."));

  const db = supabaseAdmin();
  const { data: orders } = await db.from("orders")
    .select("id, estimated_price, final_price").in("student_id", ids).neq("status", "cancelled");
  const orderIds = (orders ?? []).map(o => o.id);
  const { data: pays } = orderIds.length
    ? await db.from("payments").select("order_id, amount").in("order_id", orderIds)
    : { data: [] as { order_id: string; amount: number }[] };
  const paid = new Map<string, number>();
  for (const p of pays ?? []) paid.set(p.order_id, (paid.get(p.order_id) ?? 0) + Number(p.amount));

  const rows = (orders ?? [])
    .map(o => ({
      order_id: o.id,
      amount: money(Math.max(Number(o.final_price ?? o.estimated_price) - (paid.get(o.id) ?? 0), 0)),
      method,
      note: note || "Marked paid from Outstanding dues",
    }))
    .filter(r => r.amount > 0);
  if (rows.length) {
    const { error } = await db.from("payments").insert(rows);
    if (error) redirect("/admin/dues?error=" + encodeURIComponent("Could not record the payments. Try again."));
  }
  revalidatePath("/admin/dues");
  revalidatePath("/admin");
  revalidatePath("/admin/students");
  revalidatePath("/admin/demand");
  redirect(`/admin/dues?paid=${rows.length}`);
}
