import Link from "next/link";
import { createSupabaseServer } from "@/lib/supabase/server";
import { connectionState } from "@/lib/match";
import { cancelMatch, requestSnapshot } from "../actions";
export default async function AdminMatches() {
  const sb = await createSupabaseServer();
  const { data } = await sb.from("arena_matches").select("id, external_match_id, status, map, human_players, ai_participants, last_event_at, started_at, game_id").order("created_at", { ascending: false }).limit(60);
  return (<div className="card tablewrap"><table className="t"><thead><tr><th>Match</th><th>Status</th><th>Feed</th><th>Players</th><th>Actions</th></tr></thead><tbody>
    {(data ?? []).map((m: any) => { const c = connectionState(m); return (<tr key={m.id}>
      <td><Link href={`/live/${m.id}`}>{m.game_id} · {m.external_match_id}</Link><div className="muted" style={{ fontSize: 12 }}>{m.map}</div></td>
      <td>{m.status}</td><td>{c === "NA" ? "—" : c === "OK" ? "Healthy" : <b style={{ color: "#ffb74d" }}>Stale</b>}</td><td>{m.human_players} / {m.ai_participants}</td>
      <td className="row">{m.status === "LIVE" && c === "STALE" && <form action={requestSnapshot}><input type="hidden" name="match_id" value={m.id} /><button className="btn" style={{ minHeight: 36 }}>Request snapshot</button></form>}
        {(m.status === "LIVE" || m.status === "SCHEDULED") && <form action={cancelMatch}><input type="hidden" name="match_id" value={m.id} /><button className="btn" style={{ minHeight: 36 }}>Cancel &amp; void</button></form>}</td></tr>); })}
    {!data?.length && <tr><td colSpan={5} className="muted">No matches recorded.</td></tr>}</tbody></table></div>);
}
