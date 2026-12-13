"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { IconClose, IconMenu } from "./icons";

const links = [["/", "Home"], ["/live", "Live matches"], ["/upcoming", "Upcoming"], ["/results", "Results"], ["/tournaments", "Tournaments"], ["/crews", "Crews"], ["/rankings", "Rankings"], ["/games", "Games"]];

export function MenuSheet({ signedIn }: { signedIn: boolean }) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const path = usePathname();
  useEffect(() => setMounted(true), []);
  // close whenever the route changes (covers back/forward and links that don't go through onClick)
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    // lock page scroll behind the drawer
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [open]);

  const active = (href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(href + "/"));
  const item = (href: string, label: string) => (
    <Link key={href} href={href} onClick={() => setOpen(false)} aria-current={active(href) ? "page" : undefined}>{label}</Link>
  );

  // The drawer is portalled to <body>. The header uses backdrop-filter, which turns it into the containing
  // block for position:fixed children — rendered inside it, the drawer was only header-tall and its links
  // spilled over the page.
  const drawer = open && mounted ? createPortal(
    <div className="sheet" onClick={() => setOpen(false)} role="dialog" aria-modal="true" aria-label="Menu">
      <nav onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <span className="sheet-title">Menu</span>
          <button className="iconbtn" aria-label="Close menu" onClick={() => setOpen(false)}><IconClose width={22} height={22} /></button>
        </div>
        {links.map(([href, label]) => item(href, label))}
        <hr />
        {signedIn ? (
          <>
            {item("/dashboard", "Dashboard")}
            {item("/wallet", "Wallet")}
            {item("/settings", "Settings")}
          </>
        ) : item("/login", "Sign in")}
      </nav>
    </div>,
    document.body,
  ) : null;

  return (
    <>
      <button className="iconbtn menu-btn" aria-label="Open menu" aria-expanded={open} onClick={() => setOpen(true)}><IconMenu width={24} height={24} /></button>
      {drawer}
    </>
  );
}
