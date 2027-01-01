import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/student";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { matchesClass } from "@/lib/classes";

export const dynamic = "force-dynamic";
const money = (n: number) => Math.round(n * 100) / 100;

// One subject's prints for this student's class. Tick the ones you want, then add them to an order.
export default async function SubjectPrints({ params }: { params: Promise<{ subject: string }> }) {
  const { subject: raw } = await params;
  const subject = decodeURIComponent(raw).trim().slice(0, 60);
  const user = await currentUser();
  if (!user) redirect("/account");
  const db = supabaseAdmin();
  const { data: me } = await db.from("students")
    .select("class_name, custom_rate, blocked_at").eq("auth_user_id", user.id).maybeSingle();
  if (!me || me.blocked_at) redirect("/");

  const { data: rows } = await db.from("class_print_options")
    .select("id, subject, title, description, sheets, unit_price, storage_path, audience")
    .eq("is_active", true).order("title");
  const mine = (rows ?? []).filter(o =>
    o.subject.trim().toLowerCase() === subject.toLowerCase() && matchesClass(me.class_name, o.audience));
  const urls = await Promise.all(mine.map(o =>
    db.storage.from("order-files").createSignedUrl(o.storage_path, 600).then(r => r.data?.signedUrl ?? "")));
  const customRate = me.custom_rate != null ? Number(me.custom_rate) : null;

  return (
    <main className="mx-auto max-w-2xl space-y-5 p-5">
      <Link href="/" className="text-sm text-violet-700 underline">← Back to home</Link>
      <h1 className="text-2xl font-bold text-violet-900">{subject}</h1>
      {mine.length === 0 && <p className="text-slate-600">No prints in this subject yet.</p>}

      {mine.length > 0 && (
        <form method="get" action="/new-order" className="space-y-3">
          {mine.map((o, i) => {
            const price = customRate != null ? money(o.sheets * customRate) : Number(o.unit_price);
            return (
              <div key={o.id} className="flex flex-wrap items-start gap-3 rounded-xl border border-violet-100 p-4 shadow-sm">
                <input type="checkbox" name="pick" value={o.id} className="mt-1 h-5 w-5" aria-label={`Select ${o.title}`} />
                <div className="flex-1">
                  <div className="font-semibold">{o.title}</div>
                  {o.description && <div className="text-sm text-slate-600">{o.description}</div>}
                  <div className="text-sm">{o.sheets} sheets · ₹{price.toFixed(2)} per copy</div>
                  {urls[i] && <a href={urls[i]} target="_blank" className="mt-1 inline-block text-sm text-violet-700 underline">View PDF</a>}
                </div>
              </div>
            );
          })}
          <button className="w-full rounded-xl bg-violet-700 p-4 font-semibold text-white">Add selected to order</button>
        </form>
      )}
    </main>
  );
}
