import Link from "next/link";
import { getMyPredictions } from "@/lib/data";
import { Empty, Pills } from "@/components/ui";
import { DASH_TABS } from "../page";
export const dynamic = "force-dynamic";
export const metadata = { title: "Prediction history" };
export default async function History() {
  const preds = await getMyPredictions(200);
  return (<><h1>Predictions</h1><Pills current="/dashboard/predictions" items={DASH_TABS} />
    {preds.length ? <div className="card tablewrap"><table className="t"><thead><tr><th>Match</th><th>Pick</th><th>Result</th><th>Date</th></tr></thead><tbody>
      {preds.map((p) => <tr key={p.id}><td>{p.match_id ? <Link href={`/results/${p.match_id}`}>{p.match_title ?? "Match"}</Link> : "Tournament"}</td><td>{p.choice}</td><td>{p.resolved ? (p.correct == null ? "Void" : p.correct ? "✓ Correct" : "✗ Missed") : "Pending"}</td><td className="muted">{new Date(p.created_at).toLocaleDateString("en-GB")}</td></tr>)}
    </tbody></table></div> : <Empty title="No predictions yet" />}</>);
}
