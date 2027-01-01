"use client";
import { usePathname } from "next/navigation";
import MenuDrawer from "./menu-drawer";

// The student site's menu. The admin pages have their own menu.
export default function StudentShell({ loggedIn, children }: { loggedIn: boolean; children: React.ReactNode }) {
  const path = usePathname();
  if (path.startsWith("/admin")) return <>{children}</>;
  const items = [
    { href: "/", label: "Home", icon: "🏠" },
    { href: "/new-order", label: "Place an order", icon: "＋" },
    { href: "/account", label: loggedIn ? "My account" : "Login / Register", icon: "👤" },
    { href: "/my-orders", label: "My orders", icon: "🧾" },
    { href: "/feedback", label: "Feedback", icon: "💬" },
  ];
  return (
    <div className="min-h-screen bg-white text-slate-900">
      <MenuDrawer title="Print Shop" items={items} />
      {children}
    </div>
  );
}
