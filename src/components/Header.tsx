import Link from "next/link";
import { getUser } from "@/lib/data";
import { MenuSheet } from "./MenuSheet";
import { IconBell } from "./icons";
import { DesktopNav } from "./DesktopNav";

export function Logo() {
  return <Link href="/" className="logo" aria-label="ONARU Arena home">ONARU <b><span>ARENA</span></b></Link>;
}

export async function Header() {
  const user = await getUser().catch(() => null);
  const initial = (user?.user_metadata?.full_name ?? user?.email ?? "?").toString().trim().charAt(0).toUpperCase();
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
              <Link href="/profile" className="avatar" aria-label="Your profile">{initial}</Link>
            </>
          ) : (
            <Link href="/login" className="btn primary" style={{ minHeight: 38 }}>Sign in</Link>
          )}
        </div>
      </div>
    </header>
  );
}
