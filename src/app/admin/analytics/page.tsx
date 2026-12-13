import { createSupabaseServer } from "@/lib/supabase/server";
export default async function AdminAnalytics() {
  const sb = await createSupabaseServer();
  const cutoff = new Date(Date.now() - 60_000).toISOString();
  const count = (q: any) => q.then((r: any) => r.count ?? 0);
  const [matches, ended, preds, staleLive, ended_ids, results, unresolved] = await Promise.all([
    count(sb.from("arena_matches").select("id", { count: "exact", head: true })),
    count(sb.from("arena_matches").select("id", { count: "exact", head: true }).eq("status", "ENDED")),
    count(sb.from("arena_predictions").select("id", { count: "exact", head: true })),
    count(sb.from("arena_matches").select("id", { count: "exact", head: true }).eq("status", "LIVE").lt("last_event_at", cutoff)),
    sb.from("arena_matches").select("id").eq("status", "ENDED").then((r) => (r.data ?? []).map((x: any) => x.id as string)),
    sb.from("arena_match_results").select("match_id").then((r) => new Set((r.data ?? []).map((x: any) => x.match_id as string))),
    sb.from("arena_predictions").select("id, match_id, result:arena_prediction_results(prediction_id), match:arena_matches!inner(status)").eq("match.status", "ENDED").then((r) => (r.data ?? []).filter((p: any) => !p.result).length),
  ]);
  const noResult = (ended_ids as string[]).filter((id) => !(results as Set<string>).has(id)).length;
  const checks: [string, number, string][] = [
    ["Live matches with a stale feed", staleLive, "Server stopped reporting — may need a snapshot request or cancellation."],
    ["Ended matches without a result row", noResult, "Result resolution did not run."],
    ["Unresolved predictions on ended matches", unresolved as number, "Predictions were not scored."],
  ];
  return (<><div className="kpis"><div className="card kpi"><div className="v">{matches}</div><div className="l">Matches recorded</div></div><div className="card kpi"><div className="v">{ended}</div><div className="l">Completed</div></div><div className="card kpi"><div className="v">{preds}</div><div className="l">Predictions</div></div></div>
    <div className="card pad"><h3>Data integrity</h3><div className="list" style={{ marginTop: 8 }}>{checks.map(([l, n, h]) => <div key={l}><span className="rank" style={{ color: n ? "var(--live)" : "var(--ok)" }}>{n ? "!" : "✓"}</span><div><b>{l}</b><div className="muted" style={{ fontSize: 13 }}>{h}</div></div><b>{n}</b></div>)}</div></div></>);
}
