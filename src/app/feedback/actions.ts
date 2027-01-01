"use server";
import { redirect } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase-admin";

export async function sendFeedback(f: FormData) {
  const get = (k: string, max: number) => String(f.get(k) ?? "").trim().slice(0, max);
  const row = { name: get("name", 100), class_name: get("class_name", 50), roll_number: get("roll_number", 30), email: get("email", 200), message: get("message", 2000) };
  if (!row.name || !row.message) redirect("/feedback?result=missing");
  const db = supabaseAdmin();
  // Simple spam limit: 20 messages in 10 minutes.
  const { count } = await db.from("feedback").select("id", { count: "exact", head: true }).gt("created_at", new Date(Date.now() - 600000).toISOString());
  if ((count ?? 0) >= 20) redirect("/feedback?result=busy");
  const { error } = await db.from("feedback").insert(row);
  if (error) redirect("/feedback?result=error");

  const { RESEND_API_KEY: key, FEEDBACK_EMAIL: to } = process.env;
  if (key && to) {
    // The message is already saved, so a failed email must not fail the form.
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: "Print Shop <onboarding@resend.dev>", to, subject: "New feedback",
        text: `Name: ${row.name}\nClass: ${row.class_name}\nRoll number: ${row.roll_number}\nEmail: ${row.email}\n\n${row.message}` }),
    }).then(r => { if (!r.ok) console.error("Feedback email failed", r.status); }).catch(e => console.error(e));
  }
  redirect("/feedback?result=sent");
}
