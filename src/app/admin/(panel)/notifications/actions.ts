"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";

const id = (f: FormData) => String(f.get("id"));
const failBack = (msg: string): never => redirect(`/admin/notifications?error=${encodeURIComponent(msg)}`);

export async function markRead(f: FormData) {
  await requireAdmin();
  await supabaseAdmin().from("admin_notifications").update({ read_at: new Date().toISOString() })
    .eq("id", id(f)).is("read_at", null);
  revalidatePath("/admin/notifications");
}

export async function markAllRead() {
  await requireAdmin();
  await supabaseAdmin().from("admin_notifications").update({ read_at: new Date().toISOString() })
    .is("read_at", null).is("archived_at", null);
  revalidatePath("/admin/notifications");
}

export async function archive(f: FormData) {
  await requireAdmin();
  await supabaseAdmin().from("admin_notifications").update({ archived_at: new Date().toISOString() })
    .eq("id", id(f));
  revalidatePath("/admin/notifications");
}

// Removes the notification only. The order stays.
export async function deleteNotification(f: FormData) {
  await requireAdmin();
  await supabaseAdmin().from("admin_notifications").delete().eq("id", id(f));
  revalidatePath("/admin/notifications");
}

// Removes the order, its uploaded files, its class print snapshots and its notifications.
export async function deleteOrder(f: FormData) {
  await requireAdmin();
  const db = supabaseAdmin();
  const orderId = id(f);
  const { count } = await db.from("payments").select("id", { count: "exact", head: true }).eq("order_id", orderId);
  if (count && count > 0) failBack("This order has payments recorded, so it can't be deleted.");
  const { data: files } = await db.from("order_files").select("storage_path").eq("order_id", orderId);
  const { error } = await db.from("orders").delete().eq("id", orderId);
  if (error) failBack("Could not delete the order. Try again.");
  if (files?.length) await db.storage.from("order-files").remove(files.map(x => x.storage_path));
  revalidatePath("/admin/notifications");
  revalidatePath("/admin");
  revalidatePath("/admin/demand");
}
