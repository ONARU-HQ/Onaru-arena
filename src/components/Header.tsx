import Link from "next/link";
import { getIdentity, getUser } from "@/lib/data";
import { Avatar } from "./ui";
import { MenuSheet } from "./MenuSheet";
import { IconBell } from "./icons";
import { DesktopNav } from "./DesktopNav";

export function Logo() {
  return <Link href="/" className="logo" aria-label="ONARU Arena home">ONARU <b><span>ARENA</span></b></Link>;
}

export async function Header() {
  const user = await getUser().catch(() => null);
  // Same source as the Profile page (Arena display name), plus the Roblox headshot once linked.
  const idn = user ? await getIdentity(user.id).catch(() => null) : null;
  const name = idn?.displayName ?? String(user?.user_metadata?.full_name ?? "Spectator");
  return (
    <header className="topbar">
      <div className="topbar-in">
        <div className="row"><MenuSheet signedIn={!!user} /></div>
        <Logo />
        <div className="row" style={{ justifyContent: "flex-end" }}>
          <DesktopNav />
          {user ? (
            <>
              <Link href="/notifications" className="iconbtn" aria-label="Notifications"><IconBell width={22} height={22} /></Link>
              <Link href="/profile" style={{ display: "inline-flex" }} aria-label="Your profile"><Avatar name={name} url={idn?.avatarUrl} /></Link>
            </>
          ) : (
            <Link href="/login" className="btn primary" style={{ minHeight: 38 }}>Sign in</Link>
          )}
        </div>
      </div>
    </header>
  );
}
