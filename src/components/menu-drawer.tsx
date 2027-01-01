"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

export type MenuItem = { href: string; label: string; icon?: string };

// The same menu on desktop and phone: a ☰ bar at the top that opens the menu from the left.
export default function MenuDrawer({ title, items, footer }: { title: string; items: MenuItem[]; footer?: React.ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const isActive = (href: string) =>
    href === "/" || href === "/admin" ? path === href : path === href || path.startsWith(href + "/");

  const current = items.find(i => isActive(i.href))?.label ?? title;

  return (
    <>
      <header className="sticky top-0 z-30 flex lg:hidden items-center gap-3 bg-violet-900 px-4 py-3 text-white shadow">
        <button aria-label="Open menu" onClick={() => setOpen(true)} className="rounded-lg px-2 py-1 text-2xl hover:bg-white/10">☰</button>
        <strong className="text-lg">{current}</strong>
      </header>

      {/* Desktop: all tabs in a top bar */}
      <header className="sticky top-0 z-30 hidden bg-violet-900 text-white shadow lg:block">
        <p className="pt-3 text-center text-xl font-bold">{title}</p>
        <nav className="flex flex-wrap items-center justify-center gap-1 px-4 py-2">
          {items.map(i => (
            <Link key={i.href} href={i.href} aria-current={isActive(i.href) ? "page" : undefined}
              className={`rounded-lg px-3 py-2 text-sm font-semibold ${isActive(i.href) ? "bg-white text-violet-900" : "hover:bg-white/10"}`}>{i.label}</Link>
          ))}
          {footer && <div className="ml-4 flex items-center gap-4 rounded-lg bg-white px-3 py-1 text-violet-900 [&>div]:flex [&>div]:items-center [&>div]:gap-4 [&>div]:space-y-0">{footer}</div>}
        </nav>
      </header>

      {open && (
        <div className="fixed inset-0 z-40">
          <button aria-label="Close menu" className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <aside className="absolute left-0 top-0 flex h-full w-72 max-w-[85vw] flex-col overflow-y-auto bg-white shadow-xl">
            <div className="flex items-center justify-between bg-violet-900 px-4 py-4 text-white">
              <strong>{title}</strong>
              <button aria-label="Close menu" onClick={() => setOpen(false)} className="rounded-lg px-2 text-xl hover:bg-white/10">✕</button>
            </div>
            <nav className="flex flex-col gap-1 p-3">
              {items.map(i => (
                <Link key={i.href} href={i.href} onClick={() => setOpen(false)}
                  className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold transition ${
                    isActive(i.href) ? "bg-violet-700 text-white" : "text-violet-900 hover:bg-violet-100"}`}>
                  <span aria-hidden className="w-6 text-center">{i.icon}</span>
                  <span>{i.label}</span>
                </Link>
              ))}
            </nav>
            {footer && <div className="mt-auto border-t p-4">{footer}</div>}
          </aside>
        </div>
      )}
    </>
  );
}
