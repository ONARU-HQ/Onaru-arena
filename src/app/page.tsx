import Link from "next/link";
import Image from "next/image";
import { getLiveMatches, getUpcomingMatches, getResults } from "@/lib/data";
import { MatchCard } from "@/components/MatchCard";
import { Empty, Pills, SectionHead } from "@/components/ui";
import { RobloxNow } from "@/components/RobloxNow";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [live, upcoming, results] = await Promise.all([getLiveMatches(), getUpcomingMatches(), getResults(3)]);
  return (
    <>
      <section className="hero" aria-label="ONARU Arena">
        <Image src="/game/lagos-danfo.webp" alt="" fill priority sizes="(max-width: 1120px) 100vw, 1120px" />
        <div className="hero-in">
          <span className="eyebrow">Powered by ONARU Game Studios</span>
          <h1>The game<em>never stops.</em></h1>
          <p style={{ margin: 0, color: "#d6d6d6" }}>Live matches. Real statistics. One arena.</p>
          <div className="row" style={{ flexWrap: "wrap" }}>
            <Link className="btn primary" href="/live">Explore live matches</Link>
            <Link className="btn" href="/rankings">Rankings</Link>
          </div>
        </div>
      </section>

      <RobloxNow />

      <Pills current="/" items={[{ href: "/live", label: `Live Now (${live.length})` }, { href: "/upcoming", label: `Upcoming (${upcoming.length})` }, { href: "/results", label: "Results" }]} />

      <SectionHead title="Live matches" href="/live" />
      {live.length ? <div className="grid-2">{live.slice(0, 4).map((m) => <MatchCard key={m.id} match={m} />)}</div>
        : <Empty title="No live matches currently available">New OMO RUN matches appear here automatically the moment a game server starts one.</Empty>}

      {upcoming.length > 0 && (<><SectionHead title="Up next" href="/upcoming" /><div className="grid-2">{upcoming.slice(0, 2).map((m) => <MatchCard key={m.id} match={m} />)}</div></>)}
      {results.length > 0 && (<><SectionHead title="Latest results" href="/results" /><div className="grid-2">{results.map((m) => <MatchCard key={m.id} match={m} showStage={false} />)}</div></>)}
    </>
  );
}
