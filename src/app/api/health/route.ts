import { supabaseAdmin } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";

export async function GET() {
  const { data, error } = await supabaseAdmin().from("settings").select("rate, closing_time").single();
  if (error) {
    console.error(error);
    return Response.json({ ok: false }, { status: 500 });
  }
  return Response.json({ ok: true, ...data });
}
