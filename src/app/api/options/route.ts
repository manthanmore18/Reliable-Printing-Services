import { supabaseAdmin } from "@/lib/supabase-admin";
import { matchesClass } from "@/lib/classes";
import { authClient } from "@/lib/auth";

export const dynamic = "force-dynamic";

// Returns only the active, open class prints for the student's class. Login required.
export async function GET(req: Request) {
  const who = (await (await authClient()).auth.getUser()).data.user;
  if (!who) return Response.json({ error: "Please log in." }, { status: 401 });
  const cls = new URL(req.url).searchParams.get("class") ?? "";
  if (!cls.trim() || cls.length > 20) return Response.json({ options: [] });
  const { data, error } = await supabaseAdmin().from("class_print_options")
    .select("id, subject, title, description, sheets, unit_price, default_copies, closes_at, audience")
    .eq("is_active", true).order("subject").order("title");
  if (error) return Response.json({ error: "Could not load class prints." }, { status: 500 });
  const now = Date.now();
  const options = (data ?? [])
    .filter(o => matchesClass(cls, o.audience) && (!o.closes_at || new Date(o.closes_at).getTime() > now))
    .map(({ audience: _audience, ...rest }) => rest);
  return Response.json({ options });
}
