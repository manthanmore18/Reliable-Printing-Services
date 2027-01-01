import "server-only";
import { supabaseAdmin } from "./supabase-admin";
import { buildReport } from "./report";

export const istToday = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Kolkata" });

// Builds the report for a date and stores it. The same date is replaced, never a different date.
export async function storeReport(date: string) {
  const db = supabaseAdmin();
  const buf = await buildReport(date);
  const path = `daily/${date}.xlsx`;
  const up = await db.storage.from("reports").upload(path, new Uint8Array(buf), {
    contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", upsert: true,
  });
  if (up.error) throw up.error;
  const row = await db.from("daily_reports").upsert(
    { report_date: date, storage_path: path, updated_at: new Date().toISOString() }, { onConflict: "report_date" });
  if (row.error) throw row.error;
  return path;
}

// Once closing time has passed, makes or refreshes today's report if any order or price changed since.
export async function ensureTodayReport() {
  const db = supabaseAdmin();
  const { data: s } = await db.from("settings").select("closing_time").eq("id", 1).single();
  const nowIst = new Date().toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata", hour12: false });
  if (nowIst < String(s?.closing_time ?? "22:30:00")) return;
  const today = istToday();
  const { data: last } = await db.from("orders").select("updated_at")
    .eq("order_date", today).order("updated_at", { ascending: false }).limit(1).maybeSingle();
  const { data: row } = await db.from("daily_reports").select("updated_at").eq("report_date", today).maybeSingle();
  if (!row || (last && new Date(last.updated_at) > new Date(row.updated_at))) await storeReport(today);
}
