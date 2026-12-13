"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { IconMenu } from "./icons";

const links = [["/", "Home"], ["/live", "Live matches"], ["/upcoming", "Upcoming"], ["/results", "Results"], ["/tournaments", "Tournaments"], ["/crews", "Crews"], ["/rankings", "Rankings"], ["/games", "Games"]];

export function MenuSheet({ signedIn }: { signedIn: boolean }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  return (
    <>
      <button className="iconbtn menu-btn" aria-label="Open menu" aria-expanded={open} onClick={() => setOpen(true)}><IconMenu width={24} height={24} /></button>
      {open && (
        <div className="sheet" onClick={() => setOpen(false)} role="dialog" aria-modal="true" aria-label="Menu">
          <nav onClick={(e) => e.stopPropagation()}>
            {links.map(([href, label]) => <Link key={href} href={href} onClick={() => setOpen(false)}>{label}</Link>)}
            <hr style={{ borderColor: "var(--line)", width: "100%" }} />
            {signedIn ? (
              <>
                <Link href="/dashboard" onClick={() => setOpen(false)}>Dashboard</Link>
                <Link href="/wallet" onClick={() => setOpen(false)}>Wallet</Link>
                <Link href="/settings" onClick={() => setOpen(false)}>Settings</Link>
              </>
            ) : <Link href="/login" onClick={() => setOpen(false)}>Sign in</Link>}
          </nav>
        </div>
      )}
    </>
  );
}
