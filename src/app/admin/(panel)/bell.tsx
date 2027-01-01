"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

// Checks for new class print orders every 20 seconds.
export default function Bell() {
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      const res = await fetch("/api/admin/notifications/unread", { cache: "no-store" });
      if (res.ok && alive) setUnread((await res.json()).unread);
    };
    load();
    const t = setInterval(load, 20000);
    return () => { alive = false; clearInterval(t); };
  }, []);
  return (
    <Link href="/admin/notifications" className="flex items-center gap-1">
      Notifications
      {unread > 0 && <span className="rounded-full bg-red-500 px-2 text-xs font-bold">{unread}</span>}
    </Link>
  );
}
