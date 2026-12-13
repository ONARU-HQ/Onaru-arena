import { getRobloxLive } from "@/lib/data";

/** "Playing now" per game, from Roblox's public API. Hidden when no game has a Roblox place configured. */
export async function RobloxNow() {
  const games = await getRobloxLive().catch(() => []);
  if (!games.length) return null;
  return (
    <section className="rnow-list" aria-label="Live on Roblox">
      {games.map((g) => (
        <div key={g.gameId} className="card rnow">
          <div>
            <span className={`badge ${g.playing ? "live" : "ended"}`}>{g.playing ? "Live on Roblox" : "On Roblox"}</span>
            <h3>{g.name}</h3>
            <p className="muted" style={{ margin: "4px 0 0" }}>
              {g.playing == null ? "Live player count unavailable right now."
                : g.playing > 0 ? <><b style={{ color: "var(--text)" }}>{g.playing.toLocaleString("en-GB")}</b> playing now{g.maxPlayers ? ` · ${g.maxPlayers} max per server` : ""}</>
                : "No one in game right now — be the first in."}
            </p>
          </div>
          <a className="btn primary" href={`https://www.roblox.com/games/${g.placeId}`} target="_blank" rel="noopener noreferrer">Play on Roblox</a>
        </div>
      ))}
    </section>
  );
}
