import { authClient, isAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";

export async function GET() {
  const { data } = await (await authClient("admin")).auth.getUser();
  if (!isAdmin(data.user?.email)) return Response.json({ error: "Not allowed." }, { status: 401 });
  const { count, error } = await supabaseAdmin().from("admin_notifications")
    .select("id", { count: "exact", head: true }).is("read_at", null).is("archived_at", null);
  if (error) return Response.json({ error: "Could not load." }, { status: 500 });
  return Response.json({ unread: count ?? 0 });
}
