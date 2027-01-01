"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

// A sidebar link that is highlighted while you are on its page.
export default function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  const path = usePathname();
  const active = href === "/admin" ? path === "/admin" : path === href || path.startsWith(href + "/");
  return (
    <Link href={href} className={`rounded-lg px-3 py-2 text-sm transition ${active ? "bg-white font-semibold text-violet-900 shadow" : "hover:bg-white/10"}`}
      aria-current={active ? "page" : undefined}>
      {children}
    </Link>
  );
}
