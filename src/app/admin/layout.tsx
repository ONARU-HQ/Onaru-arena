import { notFound } from "next/navigation";
import Link from "next/link";
import { isAdmin } from "@/lib/data";
export const dynamic = "force-dynamic";
export const metadata = { title: "Admin", robots: { index: false } };
const tabs = [["/admin", "Overview"], ["/admin/matches", "Matches"], ["/admin/servers", "Servers"], ["/admin/tokens", "Tokens"], ["/admin/perks", "Perks"], ["/admin/analytics", "Analytics"], ["/admin/users", "Users"], ["/admin/audit", "Audit"]];
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  if (!(await isAdmin())) notFound();      // don't reveal the console exists
  return (<><div className="row between"><div><span className="eyebrow">Arena control</span><h1>Administration</h1></div><span className="badge soon">Restricted</span></div>
    <nav className="pills" aria-label="Admin">{tabs.map(([h, l]) => <Link key={h} href={h} className="pill">{l}</Link>)}</nav>{children}</>);
}
