import type { Connection } from "@/lib/match";
import type { Feed } from "./useLiveMatch";

export function StatusBanner({ feed, connection }: { feed: Feed; connection: Connection }) {
  if (connection === "STALE")
    return <div className="banner warn" role="alert">Connection to the game server was interrupted. Showing the last known score — waiting for the live feed to resume.</div>;
  if (feed === "reconnecting")
    return <div className="banner info" role="status">Reconnecting to the live feed…</div>;
  if (feed === "offline")
    return <div className="banner warn" role="alert">Live feed unavailable. Scores refresh every 10 seconds.</div>;
  return null;
}
