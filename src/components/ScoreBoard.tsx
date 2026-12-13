"use client";
import Image from "next/image";
import type { Match } from "@/lib/match";
import { clock, shares, sortedScores } from "@/lib/match";
import { useLiveMatch } from "./useLiveMatch";
import { CrewCrest } from "./CrewCrest";
import { StatusBanner } from "./StatusBanner";
import { IconBot, IconUsers } from "./icons";

export function ScoreBoard({ match: initial }: { match: Match }) {
  const { match: m, feed, connection, remaining } = useLiveMatch(initial);
  const [a, b] = sortedScores(m);
  const [pa, pb] = shares([a, b].filter(Boolean) as never);
  return (
    <section aria-label="Live score" style={{ display: "grid", gap: 12 }}>
      {m.status === "LIVE" && <StatusBanner feed={feed} connection={connection} />}
      <div className="card" style={{ overflow: "hidden" }}>
        <div className="mhero">
          <Image src="/game/lagos-danfo.webp" alt="" fill sizes="(max-width: 760px) 100vw, 640px" style={{ objectFit: "cover" }} priority />
          <div className="mhero-chips">
            {m.status === "LIVE" ? (connection === "STALE" ? <span className="badge stale">Interrupted</span> : <span className="badge live">Live</span>) : m.status === "ENDED" ? <span className="badge ended">Final</span> : <span className="badge soon">Upcoming</span>}
            {m.map && <span className="mapchip static">{m.map}</span>}
          </div>
        </div>
        {a && b ? (
          <div className="pad" style={{ paddingTop: 0, marginTop: -34, position: "relative" }}>
            <div className="vs">
              <div className="side"><CrewCrest crew={a.crew} /><span className="name">{a.crew.name}</span><span className="score big" aria-live="polite">{a.score.toLocaleString("en-US")}</span></div>
              <div className="mid timerbox"><span className="clock">{m.status === "ENDED" ? "FT" : clock(remaining)}</span><span className="tiny">{m.status === "ENDED" ? "Full time" : "Time remaining"}</span></div>
              <div className="side"><CrewCrest crew={b.crew} /><span className="name">{b.crew.name}</span><span className="score big" aria-live="polite">{b.score.toLocaleString("en-US")}</span></div>
            </div>
            <div className="bars" style={{ marginTop: 14 }}><div className="bar"><i style={{ width: `${pa}%` }} /></div><div className="bar right"><i style={{ width: `${pb}%` }} /></div></div>
            <div className="chips" style={{ padding: "12px 0 0" }}>
              <span><IconUsers width={16} height={16} />{m.human_players} players</span>
              <span><IconBot width={16} height={16} />{m.ai_participants} NPCs</span>
            </div>
          </div>
        ) : <div className="pad muted">Scores appear when the match starts.</div>}
      </div>
    </section>
  );
}
