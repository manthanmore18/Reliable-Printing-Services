"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { SPIRAL_PRICE } from "@/lib/spiral";

// Changes the number of bindings and moves the price by the same amount.
export async function setSpiral(id: string, f: FormData) {
  await requireAdmin();
  const n = Number(f.get("spiral"));
  if (!Number.isInteger(n) || n < 0 || n > 100) return;
  const db = supabaseAdmin();
  const { data: o } = await db.from("orders").select("spiral_count, estimated_price, final_price").eq("id", id).single();
  if (!o) return;
  const diff = (n - o.spiral_count) * SPIRAL_PRICE;
  await db.from("orders").update({
    spiral_count: n,
    estimated_price: Number(o.estimated_price) + diff,
    final_price: o.final_price == null ? null : Math.max(0, Number(o.final_price) + diff),
  }).eq("id", id);
  revalidatePath(`/admin/orders/${id}`);
}
