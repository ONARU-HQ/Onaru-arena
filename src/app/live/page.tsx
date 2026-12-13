import { getLiveMatches, getUpcomingMatches } from "@/lib/data";
import { MatchCard } from "@/components/MatchCard";
import { Empty, Pills } from "@/components/ui";
import { RobloxNow } from "@/components/RobloxNow";
import { LiveSessions } from "@/components/LiveSessions";
export const dynamic = "force-dynamic";
export const metadata = { title: "Live matches" };
export default async function Live() {
  const [live, upcoming] = await Promise.all([getLiveMatches(), getUpcomingMatches()]);
  return (<>
    <h1>Live matches</h1>
    <RobloxNow />
    <LiveSessions />
    <Pills current="/live" items={[{ href: "/live", label: `Live Now (${live.length})` }, { href: "/upcoming", label: `Upcoming (${upcoming.length})` }, { href: "/results", label: "Results" }]} />
    {live.length ? <div className="grid-2">{live.map((m) => <MatchCard key={m.id} match={m} />)}</div> : <Empty title="No live matches currently available">Check Upcoming for the next scheduled match.</Empty>}
  </>);
}
