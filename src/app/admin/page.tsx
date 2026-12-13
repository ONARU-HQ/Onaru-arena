import { createSupabaseServer } from "@/lib/supabase/server";
import { getFlags } from "@/lib/data";
import { publishAnnouncement, setGameConfig, toggleFlag } from "./actions";
export default async function Admin() {
  const sb = await createSupabaseServer();
  const since = new Date(Date.now() - 12 * 3600_000).toISOString();
  const cutoff = new Date(Date.now() - 60_000).toISOString();
  const day = new Date(); day.setUTCHours(0, 0, 0, 0);
  const [servers, live, today, recent, profiles, games, flags] = await Promise.all([
    sb.from("arena_servers").select("id", { count: "exact", head: true }).eq("status", "ONLINE").gte("last_heartbeat_at", cutoff),
    sb.from("arena_matches").select("human_players, last_event_at").eq("status", "LIVE"),
    sb.from("arena_matches").select("id", { count: "exact", head: true }).gte("created_at", day.toISOString()),
    sb.from("arena_matches").select("started_at").gte("started_at", since),
    sb.from("arena_profiles").select("user_id", { count: "exact", head: true }),
    sb.from("arena_games").select("id, name, roblox_universe_id, roblox_place_id"),
    getFlags(),
  ]);
  const liveRows = live.data ?? [];
  const players = liveRows.reduce((a, m: any) => a + (m.human_players ?? 0), 0);
  const ages = liveRows.filter((m: any) => m.last_event_at).map((m: any) => (Date.now() - Date.parse(m.last_event_at)) / 1000);
  const avgAge = ages.length ? (ages.reduce((a, b) => a + b, 0) / ages.length).toFixed(1) + "s" : "—";
  const buckets = Array.from({ length: 12 }, (_, i) => 0);
  (recent.data ?? []).forEach((m: any) => { const h = Math.floor((Date.now() - Date.parse(m.started_at)) / 3600_000); if (h >= 0 && h < 12) buckets[11 - h]++; });
  const max = Math.max(1, ...buckets);
  return (<>
    <div className="kpis">
      <div className="card kpi"><div className="v">{servers.count ?? 0}</div><div className="l">Active servers</div></div>
      <div className="card kpi"><div className="v">{liveRows.length}</div><div className="l">Live matches</div></div>
      <div className="card kpi"><div className="v">{players}</div><div className="l">Human players (live)</div></div>
      <div className="card kpi"><div className="v">{profiles.count ?? 0}</div><div className="l">Registered spectators</div></div>
      <div className="card kpi"><div className="v">{today.count ?? 0}</div><div className="l">Matches today</div></div>
      <div className="card kpi"><div className="v">{avgAge}</div><div className="l">Avg. live feed age</div></div>
    </div>
    <div className="card pad"><h3>Match activity — last 12 hours</h3>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 6, height: 90, marginTop: 12 }} role="img" aria-label="Matches started per hour">{buckets.map((n, i) => <div key={i} title={`${n} matches`} style={{ flex: 1, height: `${(n / max) * 100}%`, minHeight: 3, background: "var(--primary)", borderRadius: 3, opacity: n ? 1 : 0.2 }} />)}</div></div>
    <div className="card pad"><h3>Feature flags</h3><div className="list" style={{ marginTop: 8 }}>
      {Object.entries(flags).map(([k, v]) => <form key={k} action={toggleFlag}><span /><div><b>{k}</b>{k === "wagering" && <div className="muted" style={{ fontSize: 13 }}>Out of scope — locked off</div>}</div>
        <span><input type="hidden" name="key" value={k} /><input type="hidden" name="enabled" value={String(!v)} /><button className={`btn${v ? " primary" : ""}`} disabled={k === "wagering"}>{v ? "On" : "Off"}</button></span></form>)}</div></div>
    <div className="card pad"><h3>Games · Roblox Open Cloud</h3>
      {(games.data ?? []).map((g: any) => <form key={g.id} action={setGameConfig} className="row" style={{ flexWrap: "wrap", marginTop: 10 }}><b style={{ minWidth: 90 }}>{g.name}</b><input type="hidden" name="game_id" value={g.id} />
        <input className="input" style={{ maxWidth: 190 }} name="universe_id" placeholder="Universe ID" defaultValue={g.roblox_universe_id ?? ""} inputMode="numeric" /><input className="input" style={{ maxWidth: 190 }} name="place_id" placeholder="Place ID" defaultValue={g.roblox_place_id ?? ""} inputMode="numeric" /><button className="btn">Save</button></form>)}</div>
    <form action={publishAnnouncement} className="card pad form" style={{ maxWidth: "none", margin: 0 }}><h3>Publish announcement</h3>
      <input className="input" name="title" placeholder="Title" maxLength={120} required /><input className="input" name="body" placeholder="Details (optional)" maxLength={400} /><button className="btn primary">Publish to all spectators</button></form>
  </>);
}
