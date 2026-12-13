import Link from "next/link";
import Image from "next/image";
import { getGames } from "@/lib/data";
import { Empty } from "@/components/ui";
export const dynamic = "force-dynamic";
export const metadata = { title: "Games" };
export default async function Games() {
  const games = await getGames();
  return (<><h1>ONARU games</h1>
    {games.length ? <div className="grid-2">{games.map((g) => (
      <Link key={g.id} href={`/games/${g.slug}`} className="card mcard" style={{ display: "block" }}>
        <div style={{ position: "relative", aspectRatio: "16/9" }}><Image src={g.hero_image ?? "/game/lagos-danfo.webp"} alt="" fill sizes="(max-width: 760px) 100vw, 540px" style={{ objectFit: "cover" }} /></div>
        <div className="pad"><h2>{g.name}</h2><p className="muted" style={{ margin: "6px 0 0" }}>{g.tagline}</p></div>
      </Link>))}</div> : <Empty title="No games registered yet" />}
  </>);
}
