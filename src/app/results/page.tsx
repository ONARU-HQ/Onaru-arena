import { getLiveMatches, getResults, getUpcomingMatches } from "@/lib/data";
import { MatchCard } from "@/components/MatchCard";
import { Empty, Pills } from "@/components/ui";
export const dynamic = "force-dynamic";
export const metadata = { title: "Results" };
export default async function Results() {
  const [live, upcoming, results] = await Promise.all([getLiveMatches(), getUpcomingMatches(), getResults(40)]);
  return (<>
    <h1>Results</h1>
    <Pills current="/results" items={[{ href: "/live", label: `Live Now (${live.length})` }, { href: "/upcoming", label: `Upcoming (${upcoming.length})` }, { href: "/results", label: "Results" }]} />
    {results.length ? <div className="grid-2">{results.map((m) => <MatchCard key={m.id} match={m} showStage={false} />)}</div> : <Empty title="No completed matches yet">Final results and match reports appear here as soon as matches end.</Empty>}
  </>);
}
