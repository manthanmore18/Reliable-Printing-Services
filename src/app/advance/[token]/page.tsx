import { createHash } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { saveDeclaredAdvance } from "./actions";

export const dynamic = "force-dynamic";
const box = "mt-1 w-full rounded-lg border border-slate-300 p-3";

export default async function AdvancePage({ params, searchParams }: {
  params: Promise<{ token: string }>; searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const { token } = await params;
  const { saved, error } = await searchParams;
  const db = supabaseAdmin();
  const { data: perm } = await db.from("advance_permissions")
    .select("student_id, expires_at, revoked_at")
    .eq("token_hash", createHash("sha256").update(token).digest("hex")).maybeSingle();
  const valid = perm && !perm.revoked_at && new Date(perm.expires_at) > new Date();
  if (!valid) {
    return (
      <main className="mx-auto max-w-md p-5">
        <h1 className="text-2xl font-bold text-violet-900">Link not valid</h1>
        <p className="mt-3 text-slate-600">This link has expired or was cancelled. Ask the shop for a new one.</p>
      </main>
    );
  }
  const { data: st } = await db.from("students").select("full_name, class_name, roll_number").eq("id", perm.student_id).single();
  const { data: adv } = await db.from("advances").select("declared").eq("student_id", perm.student_id).maybeSingle();

  return (
    <main className="mx-auto max-w-md p-5">
      <h1 className="text-2xl font-bold text-violet-900">Advance declaration</h1>
      <p className="mt-2 text-sm text-slate-600">{st?.full_name} · {st?.class_name} · roll {st?.roll_number}</p>
      <p className="mt-4 text-sm">
        Enter the total amount you have already paid the shop in advance. The shop will check it.
        This does not change your order prices, and it does not pay for orders automatically.
      </p>
      {saved && <p className="mt-4 text-green-700">Saved. Thank you.</p>}
      {error && <p role="alert" className="mt-4 text-red-700">{error}</p>}
      <form action={saveDeclaredAdvance} className="mt-5 space-y-4">
        <input type="hidden" name="token" value={token} />
        <label className="block">Amount I have paid in advance (₹)
          <input name="declared" type="number" min={0} step="0.01" required defaultValue={Number(adv?.declared ?? 0)} className={box} /></label>
        <button className="w-full rounded-lg bg-violet-700 p-3 font-semibold text-white">Save amount</button>
      </form>
    </main>
  );
}
