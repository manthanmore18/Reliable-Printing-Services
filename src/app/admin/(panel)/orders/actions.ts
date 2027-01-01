"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";

function back(msg: string): never {
  redirect(`/admin/orders?error=${encodeURIComponent(msg)}`);
}

// Removes the order, its uploaded files, its class print records and its notifications.
export async function deleteOrder(f: FormData) {
  await requireAdmin();
  const db = supabaseAdmin();
  const id = String(f.get("id"));
  const { count } = await db.from("payments").select("id", { count: "exact", head: true }).eq("order_id", id);
  if (count && count > 0) back("This order has payments recorded, so it can't be deleted.");
  const { data: files } = await db.from("order_files").select("storage_path").eq("order_id", id);
  const { error } = await db.from("orders").delete().eq("id", id);
  if (error) back("Could not delete the order. Try again.");
  if (files?.length) await db.storage.from("order-files").remove(files.map(x => x.storage_path));
  revalidatePath("/admin/orders");
  revalidatePath("/admin/notifications");
  revalidatePath("/admin");
  revalidatePath("/admin/demand");
  redirect("/admin/orders?deleted=1");
}

// Sets one status on many selected orders. "printed" is stored as "completed".
const BULK = ["accepted", "pending", "completed"];
export async function bulkStatus(f: FormData) {
  await requireAdmin();
  const keep = new URLSearchParams();
  const q = String(f.get("q") ?? "").slice(0, 60);
  const filter = String(f.get("filter") ?? "");
  if (q) keep.set("q", q);
  if (filter) keep.set("status", filter);
  const done = (extra: Record<string, string>): never => {
    for (const [k, v] of Object.entries(extra)) keep.set(k, v);
    redirect(`/admin/orders?${keep.toString()}`);
  };
  const status = String(f.get("status"));
  if (!BULK.includes(status) && status !== "delete") return done({ error: "Choose a valid status." });
  const ids = f.getAll("ids").map(String).filter(id => /^[0-9a-f-]{36}$/i.test(id));
  if (ids.length === 0) return done({ error: "Tick at least one order first." });
  if (status === "delete") {
    // Orders with recorded payments are kept, so money records are never lost.
    const db = supabaseAdmin();
    const { data: paid } = await db.from("payments").select("order_id").in("order_id", ids);
    const paidSet = new Set((paid ?? []).map(p => p.order_id));
    const deletable = ids.filter(id => !paidSet.has(id));
    if (deletable.length) {
      const { data: files } = await db.from("order_files").select("storage_path").in("order_id", deletable);
      if (files?.length) await db.storage.from("order-files").remove(files.map(x => x.storage_path));
      const del = await db.from("orders").delete().in("id", deletable);
      if (del.error) return done({ error: "Could not delete the orders. Try again." });
    }
    revalidatePath("/admin/orders");
    revalidatePath("/admin");
    revalidatePath("/admin/notifications");
    return done({ bdel: String(deletable.length), skipped: String(ids.length - deletable.length) });
  }
  const { error } = await supabaseAdmin().from("orders").update({ status }).in("id", ids);
  if (error) return done({ error: "Could not update the orders. Try again." });
  revalidatePath("/admin/orders");
  revalidatePath("/admin");
  return done({ updated: String(ids.length), to: status });
}
