import { notFound } from "next/navigation";
import { getPlayer } from "@/lib/data";
export const dynamic = "force-dynamic";
export default async function Player({ params }: { params: Promise<{ playerId: string }> }) {
  const p = await getPlayer((await params).playerId);   // RLS returns only approved public profiles
  if (!p) notFound();
  return (<><h1>{p.display_name}</h1>
    <div className="kpis">
      <div className="card kpi"><div className="v">{p.matches_played}</div><div className="l">Matches</div></div>
      <div className="card kpi"><div className="v">{p.wins}</div><div className="l">Wins</div></div>
      <div className="card kpi"><div className="v">{p.mvps}</div><div className="l">MVPs</div></div>
      <div className="card kpi"><div className="v">{Number(p.total_score).toLocaleString("en-US")}</div><div className="l">Total score</div></div>
    </div></>);
}
