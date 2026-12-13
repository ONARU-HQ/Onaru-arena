import Link from "next/link";
import { notFound } from "next/navigation";
import { getMatch, getTimeline, getMyPredictionFor, getUser, getFlags, getPredictionSplit } from "@/lib/data";
import { ScoreBoard } from "@/components/ScoreBoard";
import { PredictPanel } from "@/components/PredictPanel";
import { Pills } from "@/components/ui";
import { IconBot, IconUsers } from "@/components/icons";
export const dynamic = "force-dynamic";

const TABS = ["overview", "players", "timeline", "stats"] as const;
export default async function MatchCentre({ params, searchParams }: { params: Promise<{ matchId: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { matchId } = await params;
  const tab = (TABS as readonly string[]).includes((await searchParams).tab ?? "") ? (await searchParams).tab! : "overview";
  const m = await getMatch(matchId);
  if (!m) notFound();
  const [user, flags, timeline, split] = await Promise.all([getUser(), getFlags(), getTimeline(matchId), getPredictionSplit(matchId)]);
  const mine = user ? (await getMyPredictionFor(matchId))?.choice ?? null : null;
  const base = `/live/${matchId}`;
  return (<>
    <div className="row between"><h1 style={{ fontSize: 28 }}>{m.game_name} <span className="muted" style={{ fontWeight: 600 }}>– {m.status === "ENDED" ? "Final" : m.status === "LIVE" ? "Live match" : "Match"}</span></h1>
      <Link className="btn" href={`/watch/${m.id}`}>Watch</Link></div>
    <ScoreBoard match={m} />
    <nav className="pills" aria-label="Match sections">
      {TABS.map((t) => <Link key={t} href={t === "overview" ? base : `${base}?tab=${t}`} className="pill" aria-current={t === tab ? "page" : undefined} style={{ textTransform: "capitalize" }}>{t}</Link>)}
    </nav>
    {tab === "overview" && (<>
      {flags.predictions && <PredictPanel match={m} mine={mine} signedIn={!!user} split={split} />}
      <section><h2 style={{ marginBottom: 10 }}>⚡ Live highlights</h2>
        {timeline.length ? <div className="tl"><ul>{timeline.slice(0, 5).map((t) => <li key={t.id}><time>{new Date(t.created_at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" })}</time><span>{t.public_text ?? (t.event_type === "MATCH_START" ? "Match started" : "Full time")}</span></li>)}</ul></div> : <p className="muted">Highlights appear here as the match unfolds.</p>}
      </section></>)}
    {tab === "players" && (
      <div className="card pad"><h3>Participants</h3>
        <div className="kpis" style={{ marginTop: 12, gridTemplateColumns: "1fr 1fr" }}>
          <div className="kpi"><div className="row"><IconUsers /> <span className="v">{m.human_players}</span></div><div className="l">Human players</div></div>
          <div className="kpi"><div className="row"><IconBot /> <span className="v">{m.ai_participants}</span></div><div className="l">AI participants</div></div>
        </div>
        <p className="muted" style={{ marginBottom: 0 }}>Individual player profiles are only shown once a player has been approved for public statistics.</p>
      </div>)}
    {tab === "timeline" && (timeline.length ? <div className="tl"><ul>{timeline.map((t) => <li key={t.id}><time>{new Date(t.created_at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "Africa/Lagos" })}</time><span>{t.public_text ?? (t.event_type === "MATCH_START" ? "Match started" : "Full time")}</span></li>)}</ul></div> : <p className="muted">No events yet.</p>)}
    {tab === "stats" && (
      <div className="card tablewrap"><table className="t"><thead><tr><th>Crew</th><th>Score</th><th>Kills</th><th>Objectives</th></tr></thead><tbody>
        {[...m.scores].sort((a, b) => b.score - a.score).map((s) => <tr key={s.crew.id}><td><Link href={`/crews/${s.crew.id}`}>{s.crew.name}</Link></td><td>{s.score.toLocaleString("en-US")}</td><td>{s.kills}</td><td>{s.objectives}</td></tr>)}
        {!m.scores.length && <tr><td colSpan={4} className="muted">Stats appear when the match starts.</td></tr>}
      </tbody></table></div>)}
  </>);
}
