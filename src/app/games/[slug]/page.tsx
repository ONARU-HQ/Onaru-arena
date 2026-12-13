import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { getGame, getLiveMatches, getResults } from "@/lib/data";
import { MatchCard } from "@/components/MatchCard";
import { Empty } from "@/components/ui";
export const dynamic = "force-dynamic";
export default async function GamePage({ params }: { params: Promise<{ slug: string }> }) {
  const g = await getGame((await params).slug);
  if (!g) notFound();
  const [live, results] = await Promise.all([getLiveMatches(), getResults(4)]);
  const liveHere = live.filter((m) => m.game_id === g.id), done = results.filter((m) => m.game_id === g.id);
  return (<>
    <section className="hero"><Image src={g.hero_image ?? "/game/lagos-danfo.webp"} alt="" fill priority sizes="1120px" /><div className="hero-in"><span className="eyebrow">ONARU game</span><h1>{g.name}</h1><p style={{ margin: 0, color: "#d6d6d6" }}>{g.tagline}</p><div className="row"><Link href="https://games.onaru.app/omo-run" className="btn primary" style={{ display: g.slug === "omo-run" ? "inline-flex" : "none" }}>Play on Roblox</Link></div></div></section>
    <h2>Live now</h2>
    {liveHere.length ? <div className="grid-2">{liveHere.map((m) => <MatchCard key={m.id} match={m} />)}</div> : <Empty title="No live matches currently available" />}
    {done.length > 0 && (<><h2>Recent results</h2><div className="grid-2">{done.map((m) => <MatchCard key={m.id} match={m} showStage={false} />)}</div></>)}
  </>);
}
