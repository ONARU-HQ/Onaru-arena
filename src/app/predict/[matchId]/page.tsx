import Link from "next/link";
import { notFound } from "next/navigation";
import { getFlags, getMatch, getMyPredictionFor, getUser, getPredictionSplit } from "@/lib/data";
import { PredictPanel } from "@/components/PredictPanel";
import { ScoreBoard } from "@/components/ScoreBoard";
import { Empty } from "@/components/ui";
export const dynamic = "force-dynamic";
export default async function PredictPage({ params }: { params: Promise<{ matchId: string }> }) {
  const { matchId } = await params;
  const [m, flags, user, split] = await Promise.all([getMatch(matchId), getFlags(), getUser(), getPredictionSplit(matchId)]);
  if (!m) notFound();
  const mine = user ? (await getMyPredictionFor(matchId))?.choice ?? null : null;
  return (<>
    <div><Link className="muted" href={`/live/${m.id}`}>← Match centre</Link></div>
    <h1>Make a prediction</h1>
    <ScoreBoard match={m} />
    {flags.predictions ? <PredictPanel match={m} mine={mine} signedIn={!!user} split={split} /> : <Empty title="Predictions are paused">Check back soon.</Empty>}
  </>);
}
