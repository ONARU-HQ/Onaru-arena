"use client";
import { useEffect, useRef, useState } from "react";
import { createSupabaseBrowser } from "@/lib/supabase/browser";
import { connectionState, type Connection, type Match } from "@/lib/match";

export type Feed = "connected" | "reconnecting" | "offline";

/**
 * Live state for one match: Supabase Realtime (no page refresh) with a 10s polling fallback.
 * `feed` drives the reconnection indicator; `connection` is the server-reported heartbeat state.
 */
export function useLiveMatch(initial: Match) {
  const [match, setMatch] = useState(initial);
  const [feed, setFeed] = useState<Feed>(initial.status === "LIVE" ? "reconnecting" : "connected");
  const [now, setNow] = useState(() => Date.now());
  const receivedAt = useRef(Date.now());
  const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

  useEffect(() => {
    if (initial.status !== "LIVE") return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [initial.status]);

  useEffect(() => {
    if (initial.status !== "LIVE" || !configured) { setFeed("connected"); return; }
    const sb = createSupabaseBrowser();
    const channel = sb
      .channel(`match:${initial.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "arena_matches", filter: `id=eq.${initial.id}` }, (p) => {
        const n = p.new as Partial<Match>;
        receivedAt.current = Date.now();
        setMatch((m) => ({ ...m, status: n.status ?? m.status, remaining_seconds: n.remaining_seconds ?? m.remaining_seconds, human_players: n.human_players ?? m.human_players, ai_participants: n.ai_participants ?? m.ai_participants, last_event_at: n.last_event_at ?? m.last_event_at, predictions_close_at: n.predictions_close_at ?? m.predictions_close_at, ended_at: n.ended_at ?? m.ended_at }));
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "arena_match_scores", filter: `match_id=eq.${initial.id}` }, (p) => {
        const n = p.new as { crew_id: string; score: number; objectives: number; kills?: number };
        setMatch((m) => ({ ...m, scores: m.scores.map((s) => (s.crew.id === n.crew_id ? { ...s, score: n.score, objectives: n.objectives, kills: n.kills ?? s.kills } : s)) }));
      })
      .subscribe((status) => setFeed(status === "SUBSCRIBED" ? "connected" : status === "CLOSED" ? "offline" : "reconnecting"));
    return () => { sb.removeChannel(channel); };
  }, [initial.id, initial.status, configured]);

  // Polling fallback whenever realtime is not healthy.
  useEffect(() => {
    if (initial.status !== "LIVE" || feed === "connected") return;
    const poll = async () => {
      try {
        const r = await fetch(`/api/matches/${initial.id}`, { cache: "no-store" });
        if (r.ok) { setMatch(await r.json()); receivedAt.current = Date.now(); }
      } catch { /* stays reconnecting */ }
    };
    const t = setInterval(poll, 10_000);
    return () => clearInterval(t);
  }, [initial.id, initial.status, feed]);

  const connection: Connection = connectionState(match, now);
  const elapsed = Math.floor((now - receivedAt.current) / 1000);
  const remaining = match.status === "LIVE" && connection === "OK" && match.remaining_seconds != null ? Math.max(0, match.remaining_seconds - elapsed) : match.remaining_seconds;
  return { match, feed, connection, remaining, now };
}
