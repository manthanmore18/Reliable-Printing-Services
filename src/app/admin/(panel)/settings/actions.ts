"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { UPI_ID_PATTERN } from "@/lib/upi";

const money = (n: number) => Math.round(n * 100) / 100;

// Ends the action: back to the settings page with a message or a saved notice.
function go(msg: string, ok = false): never {
  redirect(ok ? "/admin/settings?saved=1" : `/admin/settings?error=${encodeURIComponent(msg)}`);
}

function refresh() {
  revalidatePath("/", "layout");
  revalidatePath("/admin/settings");
}

// Close now, open now (optionally until a time), or go back to the automatic schedule.
export async function setOrdering(f: FormData) {
  await requireAdmin();
  const mode = String(f.get("mode"));
  if (!["auto", "open", "closed"].includes(mode)) go("Choose a valid option.");
  let until: string | null = null;
  const raw = String(f.get("until") ?? "").trim();
  if (mode === "open" && raw) {
    const d = new Date(raw + "+05:30"); // the form time is IST
    if (isNaN(d.getTime()) || d.getTime() <= Date.now()) go("The open-until time must be in the future.");
    until = d.toISOString();
  }
  const { error } = await supabaseAdmin().from("settings")
    .update({ override: mode, override_until: until }).eq("id", 1);
  if (error) go("Could not save. Try again.");
  refresh();
  go("", true);
}

// Automatic closing time and the per-sheet rate. The rate applies to new orders only.
export async function saveSchedule(f: FormData) {
  await requireAdmin();
  const closing = String(f.get("closing_time") ?? "").trim();
  const rate = Number(f.get("rate"));
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(closing)) go("Enter the closing time as HH:MM (24-hour).");
  if (!Number.isFinite(rate) || rate < 0.5 || rate > 100) go("The per-sheet rate must be between ₹0.50 and ₹100.");
  const { error } = await supabaseAdmin().from("settings")
    .update({ closing_time: closing, rate: money(rate) }).eq("id", 1);
  if (error) go("Could not save. Try again.");
  refresh();
  go("", true);
}

export async function saveUpi(f: FormData) {
  await requireAdmin();
  const upiId = String(f.get("upi_id") ?? "").trim();
  const upiName = String(f.get("upi_name") ?? "").trim().replace(/\s+/g, " ");
  if (!UPI_ID_PATTERN.test(upiId)) go("Enter a valid UPI ID, such as name@bank.");
  if (!upiName || upiName.length > 60) go("Enter the name shown to payers (up to 60 characters).");
  const { error } = await supabaseAdmin().from("settings").update({ upi_id: upiId, upi_name: upiName }).eq("id", 1);
  if (error) go("Could not save. Try again.");
  revalidatePath("/order/[code]", "page");
  go("", true);
}
