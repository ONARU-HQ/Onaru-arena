import Link from "next/link";
import { getDashboard } from "@/lib/data";
export const dynamic = "force-dynamic";
export const metadata = { title: "Profile" };
export default async function Profile() {
  const d = await getDashboard();
  if (!d) return null;
  return (<>
    <div className="row" style={{ gap: 16 }}><div className="avatar" style={{ width: 72, height: 72, fontSize: 32 }}>{d.displayName.charAt(0).toUpperCase()}</div><div><h1>{d.displayName}</h1><span className="muted">ONARU account · Arena spectator</span></div></div>
    <div className="kpis">
      <div className="card kpi"><div className="v">{d.accuracy.pct == null ? "—" : `${d.accuracy.pct}%`}</div><div className="l">Accuracy</div></div>
      <div className="card kpi"><div className="v">{d.accuracy.total}</div><div className="l">Resolved predictions</div></div>
      <div className="card kpi"><div className="v">{d.achievements.filter((a) => a.unlocked_at).length}</div><div className="l">Achievements</div></div>
      <div className="card kpi"><div className="v">{d.favoriteCrews.length}</div><div className="l">Crews followed</div></div>
    </div>
    <div className="card list">
      <Link href="/dashboard"><span className="rank">▦</span><b>Dashboard</b><span className="muted">→</span></Link>
      <Link href="/dashboard/predictions"><span className="rank">✓</span><b>Prediction history</b><span className="muted">→</span></Link>
      <Link href="/settings"><span className="rank">⚙</span><b>Settings</b><span className="muted">→</span></Link>
    </div>
    <form action="/auth/signout" method="post"><button className="btn block">Sign out</button></form>
  </>);
}
