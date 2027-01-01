import { requireAdmin } from "@/lib/auth";
import { logout } from "../actions";
import { ADMIN_LABELS as L } from "@/lib/labels";
import MenuDrawer from "@/components/menu-drawer";
import Bell from "./bell";

export default async function Panel({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  const items = [
    { href: "/admin/orders", label: L.orders, icon: "🧾" },
    { href: "/admin/excel", label: "Excel Print", icon: "📄" },
    { href: "/admin", label: L.dashboard, icon: "▦" },
    { href: "/admin/students", label: L.students, icon: "👥" },
    { href: "/admin/dues", label: L.dues, icon: "⏳" },
    { href: "/admin/expenditure", label: L.expenditure, icon: "₹" },
    { href: "/admin/reports", label: L.reports, icon: "📊" },
    { href: "/admin/saved-files", label: L.savedFiles, icon: "📁" },
    { href: "/admin/options", label: L.classPrints, icon: "📚" },
    { href: "/admin/demand", label: L.demand, icon: "📈" },
    { href: "/admin/settings", label: L.settings, icon: "⚙" },
    { href: "/admin/feedback", label: "Feedback", icon: "💬" },
    { href: "/admin/notifications", label: "Notifications", icon: "🔔" },
  ];
  return (
    <div className="min-h-screen bg-slate-50">
      <MenuDrawer title={L.brand} items={items} footer={
        <div className="space-y-3">
          <Bell />
          <form action={logout}><button className="text-sm underline">{L.logout}</button></form>
        </div>
      } />
      <main className="p-5 md:p-8">{children}</main>
    </div>
  );
}
