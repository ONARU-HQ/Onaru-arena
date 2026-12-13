import "server-only";
import type { Match } from "@/lib/match";

/**
 * DESIGN-REVIEW FIXTURES ONLY. Enabled solely by ARENA_DEMO_MODE=true and hard-disabled when
 * VERCEL_ENV=production (see lib/env.ts). Never used for real statistics (PRD §22).
 */
const alpha = { id: "c-alpha", slug: "alpha", name: "Crew Alpha", logo_url: null };
const bravo = { id: "c-bravo", slug: "bravo", name: "Crew Bravo", logo_url: null };
const now = Date.now();
const base = { game_id: "OMO_RUN", game_name: "OMO RUN", game_slug: "omo-run", ended_at: null, tournament_id: null, scheduled_for: null };

const live: Match[] = [
  { ...base, id: "00000000-0000-4000-8000-000000000021", title: "Crew Heist", map: "Rivermont", status: "LIVE", started_at: new Date(now - 96_000).toISOString(), remaining_seconds: 504, human_players: 12, ai_participants: 20, last_event_at: new Date(now).toISOString(), predictions_close_at: new Date(now + 144_000).toISOString(),
    scores: [{ crew: alpha, score: 3400, objectives: 4, kills: 0 }, { crew: bravo, score: 2800, objectives: 3, kills: 0 }] },
  { ...base, id: "00000000-0000-4000-8000-000000000022", title: "Crew Heist", map: "Ikoyi Docks", status: "LIVE", started_at: new Date(now - 300_000).toISOString(), remaining_seconds: 301, human_players: 9, ai_participants: 20, last_event_at: new Date(now).toISOString(), predictions_close_at: new Date(now - 100_000).toISOString(),
    scores: [{ crew: alpha, score: 1900, objectives: 2, kills: 0 }, { crew: bravo, score: 2250, objectives: 3, kills: 0 }] },
];
const upcoming: Match[] = [
  { ...base, id: "00000000-0000-4000-8000-000000000023", title: "Crew Heist", map: "Lekki Bridge", status: "SCHEDULED", scheduled_for: new Date(now + 3_600_000).toISOString(), started_at: null, remaining_seconds: null, human_players: 0, ai_participants: 0, last_event_at: null, predictions_close_at: null, scores: [] },
];
const results: Match[] = [
  { ...base, id: "00000000-0000-4000-8000-000000000020", title: "Crew Heist", map: "Rivermont", status: "ENDED", started_at: new Date(now - 4_000_000).toISOString(), ended_at: new Date(now - 3_300_000).toISOString(), remaining_seconds: 0, human_players: 11, ai_participants: 20, last_event_at: new Date(now - 3_300_000).toISOString(), predictions_close_at: null,
    scores: [{ crew: alpha, score: 5000, objectives: 3, kills: 0 }, { crew: bravo, score: 4100, objectives: 5, kills: 0 }] },
];

export const demo = {
  live, upcoming, results,
  timeline: [
    { id: 3, event_type: "HIGHLIGHT", public_text: "Crew Alpha secured a major loot.", created_at: new Date(now - 30_000).toISOString() },
    { id: 2, event_type: "HIGHLIGHT", public_text: "Crew Bravo cracked the second vault.", created_at: new Date(now - 62_000).toISOString() },
    { id: 1, event_type: "MATCH_START", public_text: null, created_at: new Date(now - 96_000).toISOString() },
  ],
  result: { winner_crew_id: "c-alpha", final_scores: { alpha: 5000, bravo: 4100 }, verified: false, mvp_player_id: null },
  games: [{ id: "OMO_RUN", slug: "omo-run", name: "OMO RUN", tagline: "Crew vs crew heists across Lagos.", hero_image: "/game/lagos-danfo.webp", enabled: true }],
  crews: [{ ...alpha, wins: 12, matches_played: 20, total_score: 61000 }, { ...bravo, wins: 8, matches_played: 20, total_score: 55200 }],
  leaderboards: {
    SPECTATOR_DAILY: { entries: [{ rank: 1, display_name: "Ada", correct: 4, total: 5 }, { rank: 2, display_name: "Bola", correct: 3, total: 5 }], generated_at: new Date(now).toISOString() },
    SPECTATOR_SEASON: { entries: [{ rank: 1, display_name: "Bola", correct: 31, total: 44 }], generated_at: new Date(now).toISOString() },
    CREW_GLOBAL: { entries: [{ rank: 1, name: "Crew Alpha", slug: "alpha", crew_id: "c-alpha", wins: 12, matches: 20, total_score: 61000 }, { rank: 2, name: "Crew Bravo", slug: "bravo", crew_id: "c-bravo", wins: 8, matches: 20, total_score: 55200 }], generated_at: new Date(now).toISOString() },
  },
};
