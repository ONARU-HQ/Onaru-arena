"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [["/", "Home"], ["/live", "Live"], ["/upcoming", "Upcoming"], ["/results", "Results"], ["/rankings", "Rankings"], ["/crews", "Crews"], ["/games", "Games"]];
export function DesktopNav() {
  const path = usePathname();
  return (
    <nav className="desknav" aria-label="Primary">
      {links.map(([href, label]) => (
        <Link key={href} href={href} aria-current={href === "/" ? (path === "/" ? "page" : undefined) : path.startsWith(href) ? "page" : undefined}>{label}</Link>
      ))}
    </nav>
  );
}
