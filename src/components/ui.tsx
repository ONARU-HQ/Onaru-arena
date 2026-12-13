import Link from "next/link";
import type { ReactNode } from "react";

export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="empty" role="status"><strong>{title}</strong>{children}</div>
);

export const SectionHead = ({ title, href, label = "View all" }: { title: string; href?: string; label?: string }) => (
  <div className="sectionhead"><h2>{title}</h2>{href && <Link href={href}>{label}</Link>}</div>
);

export const DemoBanner = () => (
  <div className="banner demo" role="note">DEMO DATA — design review mode. Not real matches or statistics.</div>
);

export const Pills = ({ items, current }: { items: { href: string; label: string }[]; current: string }) => (
  <nav className="pills" aria-label="Sections">
    {items.map((i) => (
      <Link key={i.href} href={i.href} className="pill" aria-current={i.href === current ? "page" : undefined}>{i.label}</Link>
    ))}
  </nav>
);

export const fmtDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" }) : "TBC";

/** Circle avatar: Roblox headshot when linked, otherwise the first letter of the display name. */
export const Avatar = ({ name, url, size }: { name: string; url?: string | null; size?: number }) => (
  <span className="avatar" style={size ? { width: size, height: size, fontSize: Math.round(size * 0.44) } : undefined} aria-hidden>
    {url
      // eslint-disable-next-line @next/next/no-img-element
      ? <img src={url} alt="" referrerPolicy="no-referrer" loading="lazy" />
      : (name.trim().charAt(0) || "?").toUpperCase()}
  </span>
);
