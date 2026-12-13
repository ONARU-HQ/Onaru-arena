import Link from "next/link";
import { getDashboard } from "@/lib/data";
import { IconChevron, IconGamepad, IconGrid, IconHistory, IconSettings } from "@/components/icons";
import { Avatar } from "@/components/ui";
export const dynamic = "force-dynamic";
export const metadata = { title: "Profile" };
export default async function Profile() {
  const d = await getDashboard();
  if (!d) return null;
  return (<>
    <div className="row" style={{ gap: 16 }}><Avatar name={d.displayName} url={d.avatarUrl} size={72} /><div><h1>{d.displayName}</h1><span className="muted">ONARU account · {d.roblox ? `Roblox @${d.roblox.username}` : "Arena spectator"}</span></div></div>
    <div className="kpis">
      <div className="card kpi"><div className="v">{d.accuracy.pct == null ? "—" : `${d.accuracy.pct}%`}</div><div className="l">Accuracy</div></div>
      <div className="card kpi"><div className="v">{d.accuracy.total}</div><div className="l">Resolved predictions</div></div>
      <div className="card kpi"><div className="v">{d.achievements.filter((a) => a.unlocked_at).length}</div><div className="l">Achievements</div></div>
      <div className="card kpi"><div className="v">{d.favoriteCrews.length}</div><div className="l">Crews followed</div></div>
    </div>
    <div className="card list">
      <Link href="/profile/roblox"><span className="ico"><IconGamepad /></span><div><b>{d.roblox ? "Roblox account" : "Connect Roblox"}</b><div className="muted" style={{ fontSize: 13 }}>{d.roblox ? `Linked as @${d.roblox.username}` : "Show your Roblox avatar and link your player profile"}</div></div><IconChevron className="chev" /></Link>
      <Link href="/dashboard"><span className="ico"><IconGrid /></span><b>Dashboard</b><IconChevron className="chev" /></Link>
      <Link href="/dashboard/predictions"><span className="ico"><IconHistory /></span><b>Prediction history</b><IconChevron className="chev" /></Link>
      <Link href="/settings"><span className="ico"><IconSettings /></span><b>Settings</b><IconChevron className="chev" /></Link>
    </div>
    <form action="/auth/signout" method="post"><button className="btn block">Sign out</button></form>
  </>);
}
