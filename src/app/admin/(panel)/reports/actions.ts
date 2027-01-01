"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { storeReport } from "@/lib/daily-report";

// Makes or refreshes the stored report for a chosen date.
export async function generateReport(f: FormData) {
  await requireAdmin();
  const date = String(f.get("date") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) redirect("/admin/reports?error=" + encodeURIComponent("Choose a valid date."));
  try {
    await storeReport(date);
  } catch (err) {
    console.error("Report failed:", err);
    redirect("/admin/reports?error=" + encodeURIComponent("Could not make the report. Try again."));
  }
  revalidatePath("/admin/reports");
  redirect(`/admin/reports?made=${date}`);
}
