"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { countPages, MAX_BYTES } from "@/lib/files";
import { classKey } from "@/lib/classes";

const BUCKET = "order-files";
const clean = (v: FormDataEntryValue | null) => String(v ?? "").trim().replace(/\s+/g, " ");

function back(msg?: string): never {
  redirect(msg ? `/admin/options?error=${encodeURIComponent(msg)}` : "/admin/options?saved=1");
}

function parse(f: FormData) {
  const subject = clean(f.get("subject")), title = clean(f.get("title"));
  const description = String(f.get("description") ?? "").trim().slice(0, 500);
  const sheets = Number(f.get("sheets")), copies = Number(f.get("default_copies"));
  const priceRaw = clean(f.get("price"));
  const price = priceRaw === "" ? null : Number(priceRaw);
  const closesRaw = ""; // the available-till feature was removed
  const closes = closesRaw ? new Date(closesRaw + "+05:30") : null; // form times are IST
  const audience = clean(f.get("audience"));
  if (!audience || audience.length > 30 || !classKey(audience)) return "Enter the class this option is for, e.g. FY IT B.";
  if (!subject || subject.length > 60) return "Enter a subject (up to 60 characters).";
  if (!title || title.length > 120) return "Enter a title (up to 120 characters).";
  if (!Number.isInteger(sheets) || sheets < 1 || sheets > 5000) return "Sheets must be a whole number from 1 to 5000.";
  if (!Number.isInteger(copies) || copies < 1 || copies > 100) return "Default copies must be 1 to 100.";
  if (price !== null && (!Number.isFinite(price) || price < 0 || price > 100000)) return "Price must be a valid amount.";
  if (closes && isNaN(closes.getTime())) return "Closing date is not valid.";
  return { audience, subject, title, description, sheets, copies, price, closes_at: closes?.toISOString() ?? null };
}

// Blank price = sheets × the current per-sheet rate from Settings, for one copy.
async function unitPrice(sheets: number, price: number | null) {
  if (price !== null) return price;
  const { data } = await supabaseAdmin().from("settings").select("rate").single();
  return sheets * Number(data?.rate ?? 2);
}

export async function createOption(f: FormData) {
  await requireAdmin();
  const p = parse(f);
  if (typeof p === "string") return back(p);
  const file = f.get("file");
  if (!(file instanceof File) || file.size === 0) return back("Choose a PDF file.");
  if (file.size > MAX_BYTES) return back("The PDF must be 20 MB or smaller.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  let pages: number;
  try { pages = await countPages(bytes, "application/pdf"); } catch { return back("That PDF is damaged or password protected."); }

  const db = supabaseAdmin();
  const path = `options/${crypto.randomUUID()}.pdf`;
  const up = await db.storage.from(BUCKET).upload(path, bytes, { contentType: "application/pdf" });
  if (up.error) return back("Could not upload the file. Try again.");
  const ins = await db.from("class_print_options").insert({
    subject: p.subject, audience: p.audience, title: p.title, description: p.description, storage_path: path,
    original_name: clean(file.name).slice(0, 200), page_count: pages, sheets: p.sheets,
    unit_price: await unitPrice(p.sheets, p.price), default_copies: p.copies, closes_at: p.closes_at,
  });
  if (ins.error) {
    await db.storage.from(BUCKET).remove([path]);
    return back("Could not save the option.");
  }
  revalidatePath("/admin/options");
  return back();
}

export async function updateOption(f: FormData) {
  await requireAdmin();
  const p = parse(f);
  if (typeof p === "string") return back(p);
  const { error } = await supabaseAdmin().from("class_print_options").update({
    subject: p.subject, audience: p.audience, title: p.title, description: p.description, sheets: p.sheets,
    unit_price: await unitPrice(p.sheets, p.price), default_copies: p.copies, closes_at: p.closes_at,
  }).eq("id", clean(f.get("id")));
  if (error) return back("Could not save changes.");
  revalidatePath("/admin/options");
  return back();
}

export async function setActive(f: FormData) {
  await requireAdmin();
  const { error } = await supabaseAdmin().from("class_print_options")
    .update({ is_active: f.get("active") === "true" }).eq("id", clean(f.get("id")));
  if (error) return back("Could not change the option.");
  revalidatePath("/admin/options");
  return back();
}

export async function deleteOption(f: FormData) {
  await requireAdmin();
  const db = supabaseAdmin();
  const id = clean(f.get("id"));
  const { data: row } = await db.from("class_print_options").select("storage_path").eq("id", id).maybeSingle();
  if (!row) return back("That option no longer exists.");
  // Fails if any order used this option. Those must be deactivated instead.
  const del = await db.from("class_print_options").delete().eq("id", id);
  if (del.error) return back("This option is already on orders, so deactivate it instead of deleting it.");
  await db.storage.from(BUCKET).remove([row.storage_path]);
  revalidatePath("/admin/options");
  return back();
}
