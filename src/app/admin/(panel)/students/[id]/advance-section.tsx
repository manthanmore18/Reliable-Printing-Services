import { supabaseAdmin } from "@/lib/supabase-admin";
import { createAdvanceLink, revokeAdvanceLink, setVerifiedAdvance } from "../actions";

const box = "mt-1 w-full rounded-lg border border-slate-300 bg-white p-2";
const btn = "rounded-lg bg-violet-700 px-4 py-2 font-semibold text-white";
const ist = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
const rs = (n: number) => `₹${Number(n).toFixed(2)}`;

export default async function AdvanceSection({ studentId, link }: { studentId: string; link?: string }) {
  const db = supabaseAdmin();
  const { data: adv } = await db.from("advances").select("declared, verified").eq("student_id", studentId).maybeSingle();
  const { data: perms } = await db.from("advance_permissions")
    .select("id, expires_at, revoked_at, created_at").eq("student_id", studentId).order("created_at", { ascending: false }).limit(10);
  const { data: hist } = await db.from("advance_history")
    .select("kind, old_amount, new_amount, created_at").eq("student_id", studentId).order("created_at", { ascending: false }).limit(20);
  const base = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const now = new Date();

  return (
    <section className="mb-5 space-y-4 rounded-xl border border-violet-100 p-4 shadow-sm">
      <h2 className="font-semibold">Advance money</h2>
      <p className="text-sm">
        Student declared: <strong>{rs(adv?.declared ?? 0)}</strong> · Admin verified: <strong>{rs(adv?.verified ?? 0)}</strong>
      </p>
      <p className="text-xs text-slate-500">Advances are never deducted from order prices. Only you can set the verified amount.</p>

      {link && (
        <div className="rounded-lg bg-green-50 p-3 text-sm">
          Send this link to the student. It's shown only now, so copy it:
          <div className="mt-1 break-all font-mono text-xs">{`${base}/advance/${link}`}</div>
        </div>
      )}

      <form action={createAdvanceLink} className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="id" value={studentId} />
        <label className="text-sm">Link valid for
          <select name="days" defaultValue="30" className={box}>
            <option value="7">7 days</option><option value="30">30 days</option><option value="90">90 days</option>
          </select></label>
        <button className={btn}>Create advance link</button>
      </form>

      <div className="space-y-2">
        <h3 className="text-sm font-semibold">Links</h3>
        {(perms ?? []).length === 0 && <p className="text-sm text-slate-600">No links yet.</p>}
        {(perms ?? []).map(p => {
          const active = !p.revoked_at && new Date(p.expires_at) > now;
          return (
            <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>Created {ist(p.created_at)} · {p.revoked_at ? "revoked" : active ? `expires ${ist(p.expires_at)}` : "expired"}</span>
              {active && (
                <form action={revokeAdvanceLink}>
                  <input type="hidden" name="id" value={studentId} />
                  <input type="hidden" name="permission" value={p.id} />
                  <button className="rounded-lg border border-red-300 px-3 py-1 text-red-700">Revoke</button>
                </form>
              )}
            </div>
          );
        })}
      </div>

      <form action={setVerifiedAdvance} className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="id" value={studentId} />
        <label className="text-sm">Verified amount I have received (₹)
          <input name="verified" type="number" min={0} step="0.01" required defaultValue={Number(adv?.verified ?? 0)} className={box} /></label>
        <button className={btn}>Save verified amount</button>
      </form>

      <div className="space-y-1">
        <h3 className="text-sm font-semibold">History</h3>
        {(hist ?? []).length === 0 && <p className="text-sm text-slate-600">No changes yet.</p>}
        {(hist ?? []).map((h, i) => (
          <p key={i} className="text-sm">{ist(h.created_at)}: {h.kind} changed from {rs(h.old_amount)} to {rs(h.new_amount)}</p>
        ))}
      </div>
    </section>
  );
}
