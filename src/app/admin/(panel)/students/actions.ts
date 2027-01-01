"use server";
import { randomBytes, createHash } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";

const money = (n: number) => Math.round(n * 100) / 100;
const UUID = /^[0-9a-f-]{36}$/i;

function back(id: string, msg?: string): never {
  redirect(`/admin/students/${id}${msg ? `?error=${encodeURIComponent(msg)}` : "?saved=1"}`);
}

// Blank = standard rate. Applies to this student's future orders.
export async function setStudentRate(f: FormData) {
  await requireAdmin();
  const id = String(f.get("id"));
  const raw = String(f.get("custom_rate") ?? "").trim();
  let value: number | null = null;
  if (raw !== "") {
    value = money(Number(raw));
    if (!Number.isFinite(value) || value < 0.5 || value > 100)
      back(id, "The custom price must be between ₹0.50 and ₹100 per sheet.");
  }
  const { error } = await supabaseAdmin().from("students").update({ custom_rate: value }).eq("id", id);
  if (error) back(id, "Could not save the custom price.");
  revalidatePath(`/admin/students/${id}`);
  back(id);
}

// Sets a new PIN or password for the student. Give it to them privately.
export async function setStudentPin(f: FormData) {
  await requireAdmin();
  const id = String(f.get("id"));
  const pin = String(f.get("newPin") ?? "").trim();
  if (!/^\d{6,10}$/.test(pin)) back(id, "The PIN must be 6 to 10 digits.");
  const db = supabaseAdmin();
  const { data: st } = await db.from("students").select("auth_user_id").eq("id", id).maybeSingle();
  if (!st?.auth_user_id) back(id, "This student hasn't created an account yet.");
  const upd = await db.auth.admin.updateUserById(st.auth_user_id, { password: pin });
  if (upd.error) back(id, "Could not reset the PIN. Try again.");
  await db.from("students").update({ pin_failed_attempts: 0, pin_locked_until: null }).eq("id", id);
  revalidatePath(`/admin/students/${id}`);
  back(id);
}

// Blocks or unblocks one student. A blocked student can't log in or place orders.
async function setBlocked(db: ReturnType<typeof supabaseAdmin>, id: string, block: boolean): Promise<string | null> {
  const { data: st } = await db.from("students").select("auth_user_id").eq("id", id).maybeSingle();
  if (!st) return "Student not found.";
  if (st.auth_user_id) {
    const r = await db.auth.admin.updateUserById(st.auth_user_id, { ban_duration: block ? "876000h" : "none" });
    if (r.error) return "Could not change the login status. Try again.";
  }
  await db.from("students").update({ blocked_at: block ? new Date().toISOString() : null }).eq("id", id);
  return null;
}

// Deletes one whole student: login, orders, payments, files, saved files and notifications.
async function removeStudent(db: ReturnType<typeof supabaseAdmin>, id: string): Promise<string | null> {
  const { data: st } = await db.from("students").select("id, auth_user_id").eq("id", id).maybeSingle();
  if (!st) return "Student not found.";
  const { data: orders } = await db.from("orders").select("id").eq("student_id", id);
  const orderIds = (orders ?? []).map(o => o.id);
  if (orderIds.length) {
    await db.from("payments").delete().in("order_id", orderIds);
    const { data: files } = await db.from("order_files").select("storage_path").in("order_id", orderIds);
    if (files?.length) await db.storage.from("order-files").remove(files.map(x => x.storage_path));
    const del = await db.from("orders").delete().in("id", orderIds);
    if (del.error) return "Could not delete the orders. Try again.";
  }
  const { data: saved } = await db.from("saved_files").select("storage_path").eq("student_id", id);
  if (saved?.length) await db.storage.from("order-files").remove(saved.map(x => x.storage_path));
  // Advances and permission links are removed automatically with the student.
  const rec = await db.from("students").delete().eq("id", id);
  if (rec.error) return "Could not delete the student. Try again.";
  if (st.auth_user_id) await db.auth.admin.deleteUser(st.auth_user_id);
  return null;
}

export async function blockStudent(f: FormData) {
  await requireAdmin();
  const id = String(f.get("id"));
  const err = await setBlocked(supabaseAdmin(), id, f.get("block") === "true");
  if (err) back(id, err);
  revalidatePath(`/admin/students/${id}`);
  back(id);
}

export async function deleteStudent(f: FormData) {
  await requireAdmin();
  const id = String(f.get("id"));
  const err = await removeStudent(supabaseAdmin(), id);
  if (err) back(id, err);
  revalidatePath("/admin/students");
  revalidatePath("/admin/dues");
  revalidatePath("/admin/notifications");
  revalidatePath("/admin");
  redirect("/admin/students?deleted=1");
}

// Block, unblock or delete many students at once from the Students page.
export async function bulkStudents(f: FormData) {
  await requireAdmin();
  const op = String(f.get("op"));
  const ids = f.getAll("ids").map(String).filter(id => UUID.test(id));
  if (!["block", "unblock", "delete"].includes(op)) redirect("/admin/students?error=" + encodeURIComponent("Choose an action."));
  if (!ids.length) redirect("/admin/students?error=" + encodeURIComponent("Tick at least one student first."));
  const db = supabaseAdmin();
  let done = 0;
  for (const id of ids) {
    const err = op === "delete" ? await removeStudent(db, id) : await setBlocked(db, id, op === "block");
    if (!err) done++;
  }
  revalidatePath("/admin/students");
  revalidatePath("/admin/dues");
  revalidatePath("/admin");
  redirect(`/admin/students?bdone=${done}&op=${op}`);
}

// Creates a private link the student can use to declare advance money. Only a hash of the link is stored.
export async function createAdvanceLink(f: FormData) {
  await requireAdmin();
  const id = String(f.get("id"));
  const days = Math.min(Math.max(Number(f.get("days")) || 30, 1), 90);
  const token = randomBytes(32).toString("base64url");
  const db = supabaseAdmin();
  await db.from("advances").upsert({ student_id: id }, { onConflict: "student_id", ignoreDuplicates: true });
  const { error } = await db.from("advance_permissions").insert({
    student_id: id,
    token_hash: createHash("sha256").update(token).digest("hex"),
    expires_at: new Date(Date.now() + days * 86400000).toISOString(),
  });
  if (error) back(id, "Could not create the link. Try again.");
  redirect(`/admin/students/${id}?link=${token}`);
}

export async function revokeAdvanceLink(f: FormData) {
  await requireAdmin();
  const id = String(f.get("id"));
  const permId = String(f.get("permission"));
  await supabaseAdmin().from("advance_permissions").update({ revoked_at: new Date().toISOString() })
    .eq("id", permId).eq("student_id", id);
  revalidatePath(`/admin/students/${id}`);
  back(id);
}

// The amount the admin has personally confirmed receiving. Shown only to the admin.
export async function setVerifiedAdvance(f: FormData) {
  await requireAdmin();
  const id = String(f.get("id"));
  const amount = money(Number(f.get("verified")));
  if (!Number.isFinite(amount) || amount < 0 || amount > 1000000) back(id, "Enter a valid amount.");
  const { error } = await supabaseAdmin().from("advances")
    .upsert({ student_id: id, verified: amount, updated_at: new Date().toISOString() }, { onConflict: "student_id" });
  if (error) back(id, "Could not save the verified amount.");
  revalidatePath(`/admin/students/${id}`);
  back(id);
}
