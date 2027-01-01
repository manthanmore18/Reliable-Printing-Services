import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ADMIN_COOKIE, STUDENT_COOKIE } from "./cookies";

export async function authClient(kind: "admin" | "student" = "student") {
  const store = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookieOptions: { name: kind === "admin" ? ADMIN_COOKIE : STUDENT_COOKIE },
    cookies: {
      getAll: () => store.getAll(),
      setAll: list => {
        try { list.forEach(c => store.set(c.name, c.value, c.options)); } catch { /* pages cannot set cookies; proxy.ts does */ }
      },
    },
  });
}

export const isAdmin = (email?: string) =>
  !!email && email.toLowerCase() === process.env.ADMIN_EMAIL?.trim().toLowerCase();

// Call this at the top of every admin page, action and API route.
export async function requireAdmin() {
  const { data } = await (await authClient("admin")).auth.getUser();
  if (!isAdmin(data.user?.email)) redirect("/admin/login");
}
