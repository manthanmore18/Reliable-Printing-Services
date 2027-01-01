import { requireAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";

export default async function AdminFeedback() {
  await requireAdmin();
  const { data, error } = await supabaseAdmin().from("feedback").select("*").order("created_at", { ascending: false }).limit(200);
  return (
    <div className="space-y-3">
      <h1 className="text-2xl font-bold text-violet-900">Feedback</h1>
      {error && <p>Feedback could not be loaded.</p>}
      {data?.length === 0 && <p>No feedback yet.</p>}
      {data?.map(x => (
        <article key={x.id} className="rounded-xl border bg-white p-4">
          <p className="whitespace-pre-wrap">{x.message}</p>
          <p className="mt-2 text-sm text-slate-500">{[x.name, x.class_name, x.roll_number, x.email].filter(Boolean).join(", ")}</p>
          <p className="text-xs text-slate-500">{new Date(x.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</p>
        </article>
      ))}
    </div>
  );
}
