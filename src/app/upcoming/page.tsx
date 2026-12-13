import { getLiveMatches, getUpcomingMatches } from "@/lib/data";
import { MatchCard } from "@/components/MatchCard";
import { Empty, Pills, fmtDate } from "@/components/ui";
export const dynamic = "force-dynamic";
export const metadata = { title: "Upcoming competitions" };
export default async function Upcoming() {
  const [live, upcoming] = await Promise.all([getLiveMatches(), getUpcomingMatches()]);
  return (<>
    <h1>Upcoming</h1>
    <Pills current="/upcoming" items={[{ href: "/live", label: `Live Now (${live.length})` }, { href: "/upcoming", label: `Upcoming (${upcoming.length})` }, { href: "/results", label: "Results" }]} />
    {upcoming.length ? <div className="grid-2">{upcoming.map((m) => (<div key={m.id} style={{ display: "grid", gap: 6 }}><span className="muted" style={{ fontSize: 13 }}>{fmtDate(m.scheduled_for)} (WAT)</span><MatchCard match={m} /></div>))}</div>
      : <Empty title="No upcoming matches yet">Scheduled competitions will be listed here.</Empty>}
  </>);
}
