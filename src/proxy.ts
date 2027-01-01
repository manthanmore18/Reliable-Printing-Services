import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_COOKIE, STUDENT_COOKIE } from "./lib/cookies";

// Keeps the admin's and students' login sessions fresh, each in its own cookie.
export async function proxy(request: NextRequest) {
  const admin = request.nextUrl.pathname.startsWith("/admin");
  let response = NextResponse.next({ request });
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookieOptions: { name: admin ? ADMIN_COOKIE : STUDENT_COOKIE },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: list => {
        list.forEach(c => request.cookies.set(c.name, c.value));
        response = NextResponse.next({ request });
        list.forEach(c => response.cookies.set(c.name, c.value, c.options));
      },
    },
  });
  await supabase.auth.getUser();
  return response;
}

export const config = { matcher: ["/", "/account", "/my-orders/:path*", "/admin/:path*"] };
