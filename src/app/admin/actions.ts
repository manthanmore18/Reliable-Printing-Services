"use server";
import { redirect } from "next/navigation";
import { authClient, isAdmin } from "@/lib/auth";

export async function login(form: FormData) {
  const supabase = await authClient("admin");
  const { data, error } = await supabase.auth.signInWithPassword({
    email: String(form.get("email")), password: String(form.get("password")),
  });
  if (error || !isAdmin(data.user?.email)) {
    if (!error) await supabase.auth.signOut();
    redirect("/admin/login?failed=1");
  }
  redirect("/admin");
}

export async function logout() {
  await (await authClient("admin")).auth.signOut();
  redirect("/admin/login");
}
