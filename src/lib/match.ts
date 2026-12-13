export const STALE_AFTER_MS = 60_000; // PRD §11: no heartbeat for 60s => interrupted/stale

export type Crew = { id: string; slug: string; name: string; logo_url: string | null };
export type MatchScore = { crew: Crew; score: number; objectives: number; kills: number };
export type MatchStatus = "SCHEDULED" | "LIVE" | "ENDED" | "CANCELLED";

export type Match = {
  id: string;
  game_id: string;
  game_name: string;
  game_slug: string;
  title: string | null;
  map: string | null;
  status: MatchStatus;
  scheduled_for: string | null;
  started_at: string | null;
  ended_at: string | null;
  remaining_seconds: number | null;
  human_players: number;
  ai_participants: number;
  last_event_at: string | null;
  predictions_close_at: string | null;
  tournament_id: string | null;
  scores: MatchScore[];
};

export type Connection = "OK" | "STALE" | "NA";

export function connectionState(m: Pick<Match, "status" | "last_event_at">, now = Date.now()): Connection {
  if (m.status !== "LIVE") return "NA";
  if (!m.last_event_at) return "STALE";
  return now - Date.parse(m.last_event_at) > STALE_AFTER_MS ? "STALE" : "OK";
}

export function clock(totalSeconds: number | null | undefined): string {
  if (totalSeconds == null) return "--:--";
  const s = Math.max(0, Math.floor(totalSeconds));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export const predictionsOpen = (m: Pick<Match, "status" | "predictions_close_at">, now = Date.now()) =>
  m.status === "SCHEDULED" || (m.status === "LIVE" && !!m.predictions_close_at && now < Date.parse(m.predictions_close_at));

/** Share of the combined score, used for the progress bars. */
export function shares(scores: MatchScore[]): number[] {
  const total = scores.reduce((a, s) => a + s.score, 0);
  return scores.map((s) => (total ? Math.round((s.score / total) * 100) : 100 / Math.max(1, scores.length)));
}

export const sortedScores = (m: Pick<Match, "scores">) => [...m.scores].sort((a, b) => a.crew.slug.localeCompare(b.crew.slug));
