import type { Metadata, Viewport } from "next";
import "./globals.css";
import StudentShell from "@/components/student-shell";
import { currentUser } from "@/lib/student";

export const metadata: Metadata = {
  title: "Campus Print Shop",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Print Shop", statusBarStyle: "default" },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/icon-192.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#4c1d95",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  return (
    <html lang="en">
      <body>
        <StudentShell loggedIn={!!user}>{children}</StudentShell>
      </body>
    </html>
  );
}
