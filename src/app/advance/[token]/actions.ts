"use server";
import { redirect } from "next/navigation";
import { createHash } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabase-admin";

const money = (n: number) => Math.round(n * 100) / 100;

export async function saveDeclaredAdvance(f: FormData) {
  const token = String(f.get("token") ?? "");
  const db = supabaseAdmin();
  const { data: perm } = await db.from("advance_permissions")
    .select("student_id, expires_at, revoked_at")
    .eq("token_hash", createHash("sha256").update(token).digest("hex")).maybeSingle();
  const valid = perm && !perm.revoked_at && new Date(perm.expires_at) > new Date();
  if (!valid) redirect(`/advance/${token}?error=${encodeURIComponent("This link is no longer valid.")}`);
  const amount = money(Number(f.get("declared")));
  if (!Number.isFinite(amount) || amount < 0 || amount > 1000000)
    redirect(`/advance/${token}?error=${encodeURIComponent("Enter an amount between 0 and 10,00,000.")}`);
  const { error } = await db.from("advances")
    .upsert({ student_id: perm.student_id, declared: amount, updated_at: new Date().toISOString() }, { onConflict: "student_id" });
  if (error) redirect(`/advance/${token}?error=${encodeURIComponent("Could not save. Try again.")}`);
  redirect(`/advance/${token}?saved=1`);
}
