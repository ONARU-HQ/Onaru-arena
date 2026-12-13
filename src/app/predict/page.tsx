import { getLiveMatches, getUpcomingMatches } from "@/lib/data";
import { MatchCard } from "@/components/MatchCard";
import { Empty } from "@/components/ui";
import { predictionsOpen } from "@/lib/match";
export const dynamic = "force-dynamic";
export const metadata = { title: "Predict" };
export default async function PredictIndex() {
  const open = [...(await getLiveMatches()), ...(await getUpcomingMatches())].filter((m) => predictionsOpen(m));
  return (<><h1>Predict</h1><p className="muted" style={{ margin: 0 }}>Free spectator predictions. Pick the winner before the window closes.</p>
    {open.length ? <div className="grid-2">{open.map((m) => <MatchCard key={m.id} match={m} />)}</div> : <Empty title="No matches open for prediction">Predictions open when a match is announced and close shortly after it starts.</Empty>}</>);
}
