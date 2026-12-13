import Link from "next/link";
import { getLeaderboard, type LeaderEntry } from "@/lib/data";
import { Empty } from "@/components/ui";
export const dynamic = "force-dynamic";
export const metadata = { title: "Rankings" };
const BOARDS = { crews: ["CREW_GLOBAL", "Crews"], daily: ["SPECTATOR_DAILY", "Spectators · Today"], season: ["SPECTATOR_SEASON", "Spectators · Season"] } as const;
export default async function Rankings({ searchParams }: { searchParams: Promise<{ board?: string }> }) {
  const key = ((await searchParams).board ?? "crews") as keyof typeof BOARDS;
  const board = BOARDS[key] ? key : "crews";
  const { entries, generated_at } = await getLeaderboard(BOARDS[board][0]);
  return (<><h1>Rankings</h1>
    <nav className="pills" aria-label="Leaderboards">{(Object.keys(BOARDS) as (keyof typeof BOARDS)[]).map((k) => <Link key={k} className="pill" href={`/rankings?board=${k}`} aria-current={k === board ? "page" : undefined}>{BOARDS[k][1]}</Link>)}</nav>
    {entries.length ? <div className="card list">{entries.map((e: LeaderEntry) => (
      <div key={e.rank}><span className={`rank${e.rank <= 3 ? " top" : ""}`}>{e.rank}</span>
        {board === "crews" ? <><div><b>{e.crew_id ? <Link href={`/crews/${e.crew_id}`}>{e.name}</Link> : e.name}</b><div className="muted" style={{ fontSize: 13 }}>{e.matches} matches</div></div><b>{e.wins} W</b></>
          : <><div><b>{e.display_name}</b><div className="muted" style={{ fontSize: 13 }}>{e.total} predictions</div></div><b>{e.correct} ✓ <span className="muted" style={{ fontWeight: 600 }}>({e.total ? Math.round(((e.correct ?? 0) / e.total) * 100) : 0}%)</span></b></>}
      </div>))}</div> : <Empty title="No rankings yet">Rankings are generated from completed matches and resolved predictions.</Empty>}
    {generated_at && <p className="muted" style={{ fontSize: 13 }}>Updated {new Date(generated_at).toLocaleString("en-GB", { timeZone: "Africa/Lagos" })} (WAT)</p>}
  </>);
}
