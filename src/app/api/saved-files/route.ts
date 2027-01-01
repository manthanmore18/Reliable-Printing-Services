import { supabaseAdmin } from "@/lib/supabase-admin";
import { authClient } from "@/lib/auth";

export const dynamic = "force-dynamic";

// The logged-in student's saved files, for the order form.
export async function GET() {
  const who = (await (await authClient()).auth.getUser()).data.user;
  if (!who) return Response.json({ files: [] }, { status: 401 });
  const db = supabaseAdmin();
  const { data: st } = await db.from("students").select("id").eq("auth_user_id", who.id).maybeSingle();
  if (!st) return Response.json({ files: [] });
  const { data } = await db.from("saved_files")
    .select("id, original_name, page_count, created_at").eq("student_id", st.id).order("created_at", { ascending: false });
  return Response.json({ files: data ?? [] });
}
