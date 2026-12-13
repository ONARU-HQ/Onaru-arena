import { getRobloxLive } from "@/lib/data";
import { getPublicServers } from "@/lib/roblox/public";

/** Running Roblox servers per game. Real sessions with player counts; no scores or teams (those need match events from the game). */
export async function LiveSessions() {
  const games = await getRobloxLive().catch(() => []);
  const blocks = (await Promise.all(games.map(async (g) => ({ g, servers: (await getPublicServers(g.placeId)) ?? [] })))).filter((b) => b.servers.length);
  if (!blocks.length) return null;
  return (
    <section aria-label="Live sessions" style={{ marginBottom: 16 }}>
      <h2>Live sessions</h2>
      <p className="muted" style={{ marginTop: 0 }}>Servers running right now. Scored matches appear here once the game reports them.</p>
      <div className="grid-2">
        {blocks.flatMap(({ g, servers }) => servers.map((s, i) => (
          <div key={s.id} className="card rnow">
            <div>
              <span className="badge live">Live</span>
              <h3>{g.name} · Server {i + 1}</h3>
              <p className="muted" style={{ margin: "4px 0 0" }}><b style={{ color: "var(--text)" }}>{s.playing}</b>{s.maxPlayers ? ` / ${s.maxPlayers}` : ""} players</p>
            </div>
            <a className="btn primary" href={`https://www.roblox.com/games/start?placeId=${g.placeId}&gameInstanceId=${s.id}`} target="_blank" rel="noopener noreferrer">Join</a>
          </div>
        )))}
      </div>
    </section>
  );
}
