"use server";
import { revalidatePath } from "next/cache";
import { currentUser } from "@/lib/student";
import { supabaseAdmin } from "@/lib/supabase-admin";

// A student removes one of their own saved files. Orders already placed keep their copy.
export async function deleteMySavedFile(f: FormData) {
  const user = await currentUser();
  if (!user) return;
  const db = supabaseAdmin();
  const id = String(f.get("id"));
  const { data: st } = await db.from("students").select("id").eq("auth_user_id", user.id).maybeSingle();
  if (!st) return;
  const { data: row } = await db.from("saved_files").select("storage_path")
    .eq("id", id).eq("student_id", st.id).maybeSingle();
  if (!row) return;
  await db.storage.from("order-files").remove([row.storage_path]);
  await db.from("saved_files").delete().eq("id", id).eq("student_id", st.id);
  revalidatePath("/");
}
