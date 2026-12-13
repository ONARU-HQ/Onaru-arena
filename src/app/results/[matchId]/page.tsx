import Link from "next/link";
import { notFound } from "next/navigation";
import { getMatch, getResult, getTimeline, getPlayer } from "@/lib/data";
import { ScoreBoard } from "@/components/ScoreBoard";
import { fmtDate } from "@/components/ui";
import { clock, sortedScores } from "@/lib/match";
export const dynamic = "force-dynamic";
export default async function Report({ params }: { params: Promise<{ matchId: string }> }) {
  const { matchId } = await params;
  const m = await getMatch(matchId);
  if (!m) notFound();
  const [result, timeline] = await Promise.all([getResult(matchId), getTimeline(matchId)]);
  const winner = result?.winner_crew_id ? m.scores.find((s) => s.crew.id === result.winner_crew_id)?.crew : null;
  const mvp = result?.verified && result.mvp_player_id ? await getPlayer(result.mvp_player_id) : null;
  const dur = m.started_at && m.ended_at ? Math.round((Date.parse(m.ended_at) - Date.parse(m.started_at)) / 1000) : null;
  return (<>
    <div><Link href="/results" className="muted">← Results</Link></div>
    <h1>{m.game_name} {m.title ? `– ${m.title}` : ""} · match report</h1>
    {m.status === "CANCELLED" && <div className="banner warn">This match was cancelled. Predictions were voided.</div>}
    <ScoreBoard match={m} />
    <div className="kpis">
      <div className="card kpi"><div className="v">{winner ? winner.name : "Draw"}</div><div className="l">Winner</div></div>
      <div className="card kpi"><div className="v">{m.map ?? "—"}</div><div className="l">Map</div></div>
      <div className="card kpi"><div className="v">{dur != null ? clock(dur) : "—"}</div><div className="l">Duration</div></div>
      <div className="card kpi"><div className="v">{m.human_players} / {m.ai_participants}</div><div className="l">Players / NPCs</div></div>
    </div>
    <div className="card pad"><h3>MVP</h3><p className="muted" style={{ marginBottom: 0 }}>{mvp ? <>Verified MVP: <b style={{ color: "var(--primary)" }}>{mvp.display_name}</b></> : "MVP is published after verification."}</p></div>
    <section><h2 style={{ marginBottom: 10 }}>Highlights</h2>
      {timeline.length ? <div className="tl"><ul>{timeline.map((t) => <li key={t.id}><time>{new Date(t.created_at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" })}</time><span>{t.public_text ?? (t.event_type === "MATCH_START" ? "Match started" : "Full time")}</span></li>)}</ul></div> : <p className="muted">No highlights recorded.</p>}
    </section>
    <p className="muted" style={{ fontSize: 13 }}>Ended {fmtDate(m.ended_at)} (WAT) · Scores are reported directly by the game server.</p>
  </>);
}
