import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Header } from "@/components/Header";
import { BottomNav } from "@/components/BottomNav";
import { isDemo } from "@/lib/env";
import { DemoBanner } from "@/components/ui";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"),
  title: { default: "ONARU Arena — The game never stops", template: "%s · ONARU Arena" },
  description: "Live matches. Live scores. Global competition. Follow ONARU games in real time.",
  openGraph: { title: "ONARU Arena", description: "Live matches. Real statistics. One arena.", siteName: "ONARU Arena", type: "website" },
};
export const viewport: Viewport = { themeColor: "#0B0B0D", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:ital,wght@0,600;0,700;0,800;1,800&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet" />
      </head>
      <body>
        <Header />
        <main className="shell">
          <div className="page">
            {isDemo() && <DemoBanner />}
            {children}
          </div>
          <footer className="site">Powered by ONARU Game Studios · arena.onaru.app</footer>
        </main>
        <BottomNav />
      </body>
    </html>
  );
}
