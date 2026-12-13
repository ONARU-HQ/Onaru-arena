"use client";
import Link from "next/link";
import Image from "next/image";
import type { Match } from "@/lib/match";
import { clock, predictionsOpen, shares, sortedScores } from "@/lib/match";
import { useLiveMatch } from "./useLiveMatch";
import { CrewCrest } from "./CrewCrest";
import { IconBot, IconPlay, IconPredict, IconSwords, IconUsers } from "./icons";

export function MatchCard({ match: initial, showStage = true }: { match: Match; showStage?: boolean }) {
  const { match: m, connection, remaining, now } = useLiveMatch(initial);
  const [a, b] = sortedScores(m);
  const [pa, pb] = shares([a, b].filter(Boolean) as never);
  const open = predictionsOpen(m, now);
  const badge = m.status === "LIVE" ? (connection === "STALE" ? <span className="badge stale">Interrupted</span> : <span className="badge live">Live</span>)
    : m.status === "ENDED" ? <span className="badge ended">Final</span> : <span className="badge soon">Upcoming</span>;
  return (
    <article className="card mcard">
      <div className="mcard-top">
        <div className="row">{badge}<span className="title">{m.game_name}{m.title ? ` – ${m.title}` : ""}</span></div>
      </div>
      <div className="stage">
        {showStage && <Image src="/game/lagos-danfo.webp" alt="" fill sizes="(max-width: 760px) 100vw, 520px" style={{ objectFit: "cover", zIndex: -2 }} />}
        {m.map && <span className="mapchip">{m.map}</span>}
        {a && b ? (
          <div className="vs">
            <div className="side"><CrewCrest crew={a.crew} /><span className="name">{a.crew.name}</span><span className="score">{a.score.toLocaleString("en-US")}</span></div>
            <div className="mid">
              <span className="clock">{m.status === "LIVE" ? clock(remaining) : m.status === "ENDED" ? "FT" : "—"}</span>
              <span className="tiny">{m.status === "LIVE" ? "Time remaining" : m.status === "ENDED" ? "Full time" : "Not started"}</span>
              <span className="vsl">VS</span>
            </div>
            <div className="side"><CrewCrest crew={b.crew} /><span className="name">{b.crew.name}</span><span className="score">{b.score.toLocaleString("en-US")}</span></div>
          </div>
        ) : (
          <div className="mid" style={{ padding: "28px 0 6px" }}><span className="clock">Crews TBC</span><span className="tiny">Scores appear when the match starts</span></div>
        )}
        {a && b && <div className="bars"><div className="bar" aria-hidden><i style={{ width: `${pa}%` }} /></div><div className="bar right" aria-hidden><i style={{ width: `${pb}%` }} /></div></div>}
      </div>
      <div className="chips" aria-label="Participants">
        <span><IconUsers width={18} height={18} />{m.human_players} Players</span>
        <span><IconBot width={18} height={18} />{m.ai_participants} NPCs</span>
        <span><IconSwords width={18} height={18} />Crew vs Crew</span>
      </div>
      <div className="cta">
        {m.status === "ENDED" ? <Link className="btn primary" href={`/results/${m.id}`}>View match report</Link>
          : open ? <Link className="btn primary" href={`/predict/${m.id}`}><IconPredict width={20} height={20} />Make a Prediction</Link>
          : <Link className="btn primary" href={`/live/${m.id}`}>{m.status === "LIVE" ? "Open match centre" : "Match details"}</Link>}
        <Link className="btn" href={m.status === "ENDED" ? `/results/${m.id}` : `/watch/${m.id}`} aria-label="Watch"><IconPlay width={22} height={22} /></Link>
      </div>
    </article>
  );
}
