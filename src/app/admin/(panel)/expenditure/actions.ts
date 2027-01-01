"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";

const back = (msg?: string): never =>
  redirect(msg ? `/admin/expenditure?error=${encodeURIComponent(msg)}` : "/admin/expenditure?saved=1");

// A paper purchase: reams bought and what they cost in total.
export async function addPaper(f: FormData) {
  await requireAdmin();
  const reams = Number(f.get("reams"));
  const cost = Math.round(Number(f.get("total_cost")) * 100) / 100;
  if (!Number.isInteger(reams) || reams < 1 || reams > 1000) back("Reams must be a whole number from 1 to 1000.");
  if (!Number.isFinite(cost) || cost < 0 || cost > 1000000) back("Enter the total price you paid.");
  const { error } = await supabaseAdmin().from("paper_purchases").insert({ reams, total_cost: cost, note: String(f.get("note") ?? "").trim().slice(0, 200) || null });
  if (error) back("Could not save the purchase.");
  revalidatePath("/admin/expenditure");
  back();
}

// A toner refill. "Toner is empty" records the price paid (250, 500 or a custom amount).
export async function addToner(f: FormData) {
  await requireAdmin();
  const preset = String(f.get("amount"));
  const amount = Math.round(Number(preset === "custom" ? f.get("custom") : preset) * 100) / 100;
  const yieldSheets = Number(f.get("yield_sheets"));
  if (!Number.isFinite(amount) || amount < 0 || amount > 1000000) back("Enter a valid refill price.");
  if (!Number.isInteger(yieldSheets) || yieldSheets < 100 || yieldSheets > 20000) back("Enter how many sheets one toner prints (100 to 20000).");
  const { error } = await supabaseAdmin().from("toner_refills").insert({
    amount, yield_sheets: yieldSheets, note: String(f.get("note") ?? "").trim().slice(0, 200) || null,
  });
  if (error) back("Could not save the refill.");
  revalidatePath("/admin/expenditure");
  back();
}
