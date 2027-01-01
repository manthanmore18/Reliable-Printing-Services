import "server-only";
import { supabaseAdmin } from "./supabase-admin";

export async function getShop() {
  const { data, error } = await supabaseAdmin().from("settings").select("*").single();
  if (error) throw error;
  const overrideActive =
    data.override !== "auto" && (!data.override_until || new Date(data.override_until) > new Date());
  const istNow = new Date().toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata" }); // "HH:MM:SS"
  const open = overrideActive ? data.override === "open" : istNow < data.closing_time;
  return { open, rate: Number(data.rate) };
}
