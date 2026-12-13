import { createSupabaseServer } from "@/lib/supabase/server";
export default async function AdminServers() {
  const sb = await createSupabaseServer();
  const { data } = await sb.from("arena_servers").select("id, game_id, server_id, status, human_players, ai_participants, last_heartbeat_at").order("last_heartbeat_at", { ascending: false }).limit(100);
  return (<div className="card tablewrap"><table className="t"><thead><tr><th>Game</th><th>Server (job)</th><th>State</th><th>Players / NPCs</th><th>Last heartbeat</th></tr></thead><tbody>
    {(data ?? []).map((s: any) => { const age = Math.round((Date.now() - Date.parse(s.last_heartbeat_at)) / 1000); const up = s.status === "ONLINE" && age <= 60;
      return <tr key={s.id}><td>{s.game_id}</td><td><code>{s.server_id.slice(0, 12)}…</code></td><td>{up ? <span className="ok">Online</span> : <span className="muted">Offline</span>}</td><td>{s.human_players} / {s.ai_participants}</td><td className="muted">{age}s ago</td></tr>; })}
    {!data?.length && <tr><td colSpan={5} className="muted">No game servers have registered yet.</td></tr>}</tbody></table></div>);
}
