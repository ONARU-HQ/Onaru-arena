import Link from "next/link";
import { IconChevron } from "@/components/icons";
import { getDashboard, getLiveMatches, getMyPredictions } from "@/lib/data";
import { MatchCard } from "@/components/MatchCard";
import { CrewCrest } from "@/components/CrewCrest";
import { Empty, Pills, SectionHead } from "@/components/ui";
export const dynamic = "force-dynamic";
export const metadata = { title: "Dashboard" };
export const DASH_TABS = [{ href: "/dashboard", label: "Overview" }, { href: "/dashboard/predictions", label: "Predictions" }, { href: "/dashboard/achievements", label: "Achievements" }, { href: "/dashboard/activity", label: "Activity" }];
export default async function Dashboard() {
  const [d, live, preds] = await Promise.all([getDashboard(), getLiveMatches(), getMyPredictions(5)]);
  if (!d) return null;
  const daily = d.standing.find((s) => s.scope === "SPECTATOR_DAILY"), season = d.standing.find((s) => s.scope === "SPECTATOR_SEASON");
  const unlocked = d.achievements.filter((a) => a.unlocked_at);
  return (<>
    <div className="row between"><div><span className="eyebrow">Welcome back</span><h1>{d.displayName}</h1></div><Link href="/notifications" className="btn">{d.unread ? `${d.unread} new` : "Notifications"}</Link></div>
    <Pills current="/dashboard" items={DASH_TABS} />
    <div className="kpis">
      <div className="card kpi"><div className="v">{d.accuracy.pct == null ? "—" : `${d.accuracy.pct}%`}</div><div className="l">Prediction accuracy ({d.accuracy.correct}/{d.accuracy.total})</div></div>
      <div className="card kpi"><div className="v">{daily ? `#${daily.rank}` : "—"}</div><div className="l">Daily rank</div></div>
      <div className="card kpi"><div className="v">{season ? `#${season.rank}` : "—"}</div><div className="l">Season rank</div></div>
      <div className="card kpi"><div className="v">{unlocked.length}/{d.achievements.length}</div><div className="l">Achievements</div></div>
    </div>
    <SectionHead title="Live now" href="/live" />
    {live.length ? <div className="grid-2">{live.slice(0, 2).map((m) => <MatchCard key={m.id} match={m} />)}</div> : <Empty title="No live matches currently available" />}
    <SectionHead title="Followed crews" href="/crews" label="Find crews" />
    {d.favoriteCrews.length ? <div className="card list">{d.favoriteCrews.map((c) => <Link key={c.id} href={`/crews/${c.id}`}><CrewCrest crew={c} small /><b>{c.name}</b><IconChevron className="chev" /></Link>)}</div> : <Empty title="You're not following any crews yet" />}
    <SectionHead title="Recent predictions" href="/dashboard/predictions" />
    {preds.length ? <div className="card list">{preds.map((p) => <Link key={p.id} href={p.match_id ? `/results/${p.match_id}` : "#"}><span className="rank">{p.resolved ? (p.correct == null ? "—" : p.correct ? "✓" : "✗") : "…"}</span><div><b>{p.choice}</b><div className="muted" style={{ fontSize: 13 }}>{p.match_title ?? p.type}</div></div><span className="muted" style={{ fontSize: 13 }}>{p.resolved ? (p.correct == null ? "Void" : p.correct ? "Correct" : "Missed") : "Pending"}</span></Link>)}</div> : <Empty title="No predictions yet"><Link href="/predict" style={{ color: "var(--primary)", fontWeight: 700 }}>Make your first prediction</Link></Empty>}
  </>);
}
