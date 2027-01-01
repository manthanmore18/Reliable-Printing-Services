"use server";
import { SPIRAL_PRICE } from "@/lib/spiral";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { currentUser } from "@/lib/student";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getShop } from "@/lib/shop";

const money = (n: number) => Math.round(n * 100) / 100;

function back(msg: string): never {
  redirect(`/my-orders?error=${encodeURIComponent(msg)}`);
}

// The order, but only if it belongs to the logged-in student.
async function myOrder(orderId: string) {
  const user = await currentUser();
  if (!user) redirect("/account");
  const db = supabaseAdmin();
  const { data: st } = await db.from("students").select("id").eq("auth_user_id", user.id).maybeSingle();
  if (!st) return null;
  const { data } = await db.from("orders").select("*").eq("id", orderId).eq("student_id", st.id).maybeSingle();
  return data;
}

export async function deleteMyOrder(f: FormData) {
  const order = await myOrder(String(f.get("id")));
  if (!order) back("That order was not found.");
  if (order.status !== "pending") back("Only pending orders can be deleted. Contact the shop.");
  const db = supabaseAdmin();
  const { data: files } = await db.from("order_files").select("storage_path").eq("order_id", order.id);
  const { error } = await db.from("orders").delete().eq("id", order.id);
  if (error) back("Could not delete the order. Try again.");
  if (files?.length) await db.storage.from("order-files").remove(files.map(x => x.storage_path));
  revalidatePath("/my-orders");
  revalidatePath("/admin/notifications");
  revalidatePath("/admin");
}

export async function saveMyOrder(f: FormData) {
  const id = String(f.get("id"));
  const order = await myOrder(id);
  if (!order) back("That order was not found.");
  if (order.status !== "pending") back("Only pending orders can be changed. Contact the shop.");
  const shop = await getShop();
  if (!shop.open) back("Orders are closed, so this order can't be changed now.");

  const db = supabaseAdmin();
  const description = String(f.get("description") ?? "").trim().slice(0, 1000);
  const copies = Number(f.get("copies"));
  const payment = String(f.get("payment"));
  if (!Number.isInteger(copies) || copies < 1 || copies > 100) back("Copies must be 1 to 100.");
  if (payment !== "cash" && payment !== "upi") back("Choose cash or UPI.");

  // Files can't be swapped here. Their sheet count stays as it was.
  const { count: fileCount } = await db.from("order_files").select("id", { count: "exact", head: true }).eq("order_id", id);
  const lines = (await db.from("order_print_options").select("id, copies, unit_price_snapshot").eq("order_id", id)).data ?? [];
  const sheets = fileCount ? Number(order.sheets) : Number(f.get("sheets") ?? 0);
  if (!fileCount && (!Number.isInteger(sheets) || sheets < 0 || sheets > 5000)) back("Sheets must be 0 to 5000.");
  if (!fileCount && !lines.length && (!description || sheets < 1))
    back("Add a description and a sheet count, or keep at least one class print.");

  const optCopies = new Map<string, number>();
  for (const l of lines) {
    const c = Number(f.get(`opt_${l.id}`));
    if (!Number.isInteger(c) || c < 1 || c > 100) back("Copies for each class print must be 1 to 100.");
    optCopies.set(l.id, c);
  }
  const estimate = money(
    sheets * copies * Number(order.rate) +
    lines.reduce((t, l) => t + Number(l.unit_price_snapshot) * (optCopies.get(l.id) ?? 1), 0) +
    Number(order.spiral_count ?? 0) * SPIRAL_PRICE,
  );

  const { error } = await db.from("orders").update({
    description, copies, sheets, payment_preference: payment, rate: Number(order.rate), estimated_price: estimate,
  }).eq("id", id);
  if (error) back("Could not save changes. Try again.");
  for (const [lineId, c] of optCopies) {
    await db.from("order_print_options").update({ copies: c }).eq("id", lineId);
  }
  revalidatePath("/my-orders");
  revalidatePath("/admin/notifications");
  redirect("/my-orders?saved=1");
}
