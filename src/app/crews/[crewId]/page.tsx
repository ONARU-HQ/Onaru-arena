import { notFound } from "next/navigation";
import { getCrew, getUser } from "@/lib/data";
import { CrewCrest } from "@/components/CrewCrest";
import { FollowButton } from "@/components/FollowButton";
import { createSupabaseServer } from "@/lib/supabase/server";
export const dynamic = "force-dynamic";
export default async function CrewPage({ params }: { params: Promise<{ crewId: string }> }) {
  const c = await getCrew((await params).crewId);
  if (!c) notFound();
  const user = await getUser();
  let following = false;
  if (user) { const sb = await createSupabaseServer(); const { data } = await sb.from("arena_favorites").select("target_id").eq("target_type", "CREW").eq("target_id", c.id).maybeSingle(); following = !!data; }
  const rate = c.matches_played ? Math.round((c.wins / c.matches_played) * 100) : null;
  return (<>
    <div className="row between"><div className="row" style={{ gap: 14 }}><CrewCrest crew={c} /><h1>{c.name}</h1></div><FollowButton crewId={c.id} initial={following} signedIn={!!user} /></div>
    <div className="kpis">
      <div className="card kpi"><div className="v">{c.matches_played}</div><div className="l">Matches</div></div>
      <div className="card kpi"><div className="v">{c.wins}</div><div className="l">Wins</div></div>
      <div className="card kpi"><div className="v">{rate == null ? "—" : `${rate}%`}</div><div className="l">Win rate</div></div>
      <div className="card kpi"><div className="v">{c.total_score.toLocaleString("en-US")}</div><div className="l">Total score</div></div>
    </div></>);
}
