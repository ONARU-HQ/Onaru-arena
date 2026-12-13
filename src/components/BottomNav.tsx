"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconHome, IconLive, IconPredict, IconRank, IconUser } from "./icons";

const items = [
  { href: "/", label: "Home", Icon: IconHome },
  { href: "/live", label: "Live", Icon: IconLive },
  { href: "/predict", label: "Predict", Icon: IconPredict },
  { href: "/rankings", label: "Rankings", Icon: IconRank },
  { href: "/profile", label: "Profile", Icon: IconUser },
];

export function BottomNav() {
  const path = usePathname();
  const active = (href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(href + "/") || (href === "/live" && path.startsWith("/watch")));
  return (
    <nav className="bottomnav" aria-label="Main">
      <ul>
        {items.map(({ href, label, Icon }) => (
          <li key={href}>
            <Link href={href} aria-current={active(href) ? "page" : undefined}><Icon />{label}</Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
