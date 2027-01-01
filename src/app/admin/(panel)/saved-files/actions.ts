"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";

// Removes a saved file for good. Orders already placed with it keep their own copy.
export async function deleteSavedFile(f: FormData) {
  await requireAdmin();
  const db = supabaseAdmin();
  const id = String(f.get("id"));
  const { data: row } = await db.from("saved_files").select("storage_path").eq("id", id).maybeSingle();
  if (row) await db.storage.from("order-files").remove([row.storage_path]);
  await db.from("saved_files").delete().eq("id", id);
  revalidatePath("/admin/saved-files");
  redirect("/admin/saved-files?deleted=1");
}
