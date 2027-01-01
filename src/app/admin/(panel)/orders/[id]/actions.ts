"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";

const STATUSES = ["pending", "accepted", "printing", "ready", "completed", "cancelled"];
const money = (n: number) => Math.round(n * 100) / 100;

function back(id: string, msg?: string): never {
  redirect(`/admin/orders/${id}${msg ? `?error=${encodeURIComponent(msg)}` : "?saved=1"}`);
}

// Sums what has been recorded so far, and what is still owed.
async function balance(orderId: string) {
  const db = supabaseAdmin();
  const { data: order } = await db.from("orders").select("final_price, estimated_price").eq("id", orderId).maybeSingle();
  const { data: pays } = await db.from("payments").select("amount").eq("order_id", orderId);
  const price = money(Number(order?.final_price ?? order?.estimated_price ?? 0));
  const paid = money((pays ?? []).reduce((t, p) => t + Number(p.amount), 0));
  return { price, paid, outstanding: money(Math.max(price - paid, 0)) };
}

export async function setStatus(f: FormData) {
  await requireAdmin();
  const id = String(f.get("id"));
  const status = String(f.get("status"));
  if (!STATUSES.includes(status)) back(id, "Choose a valid status.");
  const { error } = await supabaseAdmin().from("orders").update({ status }).eq("id", id);
  if (error) back(id, "Could not update the status.");
  revalidatePath(`/admin/orders/${id}`);
  revalidatePath("/admin/orders");
  back(id);
}

// Blank = use the estimate. The final price can't drop below what has already been paid.
export async function setFinalPrice(f: FormData) {
  await requireAdmin();
  const id = String(f.get("id"));
  const raw = String(f.get("final") ?? "").trim();
  let final: number | null = null;
  if (raw !== "") {
    final = Number(raw);
    if (!Number.isFinite(final) || final < 0 || final > 1000000) back(id, "Enter a valid price, or leave it blank to use the estimate.");
    final = money(final);
    const { paid } = await balance(id);
    if (final < paid) back(id, `The final price can't be less than the ₹${paid} already paid.`);
  }
  const { error } = await supabaseAdmin().from("orders").update({ final_price: final }).eq("id", id);
  if (error) back(id, "Could not save the price.");
  revalidatePath(`/admin/orders/${id}`);
  revalidatePath("/admin");
  back(id);
}

// Records a payment. It can't be more than what is still owed, so balances never go negative.
export async function addPayment(f: FormData) {
  await requireAdmin();
  const id = String(f.get("id"));
  const amount = money(Number(f.get("amount")));
  const method = String(f.get("method"));
  const note = String(f.get("note") ?? "").trim().slice(0, 200);
  if (!(amount > 0)) back(id, "Enter an amount greater than zero.");
  if (method !== "cash" && method !== "upi") back(id, "Choose cash or UPI.");
  const { outstanding } = await balance(id);
  if (outstanding <= 0) back(id, "Nothing is owed on this order.");
  if (amount > outstanding) back(id, `The amount is more than the ₹${outstanding} still owed.`);
  const { error } = await supabaseAdmin().from("payments").insert({ order_id: id, amount, method, note: note || null });
  if (error) back(id, "Could not record the payment.");
  revalidatePath(`/admin/orders/${id}`);
  revalidatePath("/admin");
  revalidatePath("/admin/demand");
  back(id);
}

// One click for an online payment you have received. Records the full outstanding amount as UPI.
export async function markPaidInFull(f: FormData) {
  await requireAdmin();
  const id = String(f.get("id"));
  const { outstanding } = await balance(id);
  if (outstanding <= 0) back(id, "This order is already fully paid.");
  const { error } = await supabaseAdmin().from("payments").insert({
    order_id: id, amount: outstanding, method: "upi", note: "Online payment received",
  });
  if (error) back(id, "Could not record the payment.");
  revalidatePath(`/admin/orders/${id}`);
  revalidatePath("/admin");
  revalidatePath("/admin/demand");
  back(id);
}

// Sets a new PIN for the student on this order. Give it to them privately.
export async function resetStudentPin(f: FormData) {
  await requireAdmin();
  const id = String(f.get("id"));
  const pin = String(f.get("newPin") ?? "").trim();
  if (!/^\d{6,10}$/.test(pin)) back(id, "The PIN must be 6 to 10 digits.");
  const db = supabaseAdmin();
  const { data: order } = await db.from("orders").select("student_id").eq("id", id).maybeSingle();
  const { data: st } = order
    ? await db.from("students").select("id, auth_user_id").eq("id", order.student_id).maybeSingle()
    : { data: null };
  if (!st?.auth_user_id) back(id, "This student hasn't created an account yet.");
  const upd = await db.auth.admin.updateUserById(st.auth_user_id, { password: pin });
  if (upd.error) back(id, "Could not reset the PIN. Try again.");
  await db.from("students").update({ pin_failed_attempts: 0, pin_locked_until: null }).eq("id", st.id);
  revalidatePath(`/admin/orders/${id}`);
  back(id);
}

// Custom price per sheet for this student's future orders. Blank = the standard rate.
export async function setCustomRate(f: FormData) {
  await requireAdmin();
  const id = String(f.get("id"));
  const raw = String(f.get("custom_rate") ?? "").trim();
  let value: number | null = null;
  if (raw !== "") {
    value = money(Number(raw));
    if (!Number.isFinite(value) || value < 0.5 || value > 100)
      back(id, "The custom price must be between ₹0.50 and ₹100 per sheet.");
  }
  const db = supabaseAdmin();
  const { data: order } = await db.from("orders").select("student_id").eq("id", id).maybeSingle();
  if (!order) back(id, "Order not found.");
  const { error } = await db.from("students").update({ custom_rate: value }).eq("id", order.student_id);
  if (error) back(id, "Could not save the custom price.");
  revalidatePath(`/admin/orders/${id}`);
  back(id);
}
