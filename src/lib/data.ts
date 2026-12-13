import "server-only";
import { createSupabasePublic, createSupabaseServer } from "@/lib/supabase/server";
import { hasSupabase, isDemo } from "@/lib/env";
import type { Crew, Match, MatchScore } from "@/lib/match";
import { demo } from "@/lib/demo";
import { getAvatarHeadshot, getGameLive, getPublicServers, universeFromPlace } from "@/lib/roblox/public";

type Row = Record<string, any>;

const MATCH_COLS = `id, game_id, title, map, status, scheduled_for, started_at, ended_at, remaining_seconds,
  human_players, ai_participants, last_event_at, predictions_close_at, tournament_id,
  game:arena_games(name, slug),
  scores:arena_match_scores(score, objectives, kills, crew:arena_crews(id, slug, name, logo_url))`;

function toMatch(r: Row): Match {
  return {
    id: r.id, game_id: r.game_id, game_name: r.game?.name ?? r.game_id, game_slug: r.game?.slug ?? "",
    title: r.title, map: r.map, status: r.status, scheduled_for: r.scheduled_for, started_at: r.started_at,
    ended_at: r.ended_at, remaining_seconds: r.remaining_seconds, human_players: r.human_players,
    ai_participants: r.ai_participants, last_event_at: r.last_event_at, predictions_close_at: r.predictions_close_at,
    tournament_id: r.tournament_id,
    scores: (r.scores ?? []).map((s: Row): MatchScore => ({ crew: s.crew as Crew, score: s.score, objectives: s.objectives, kills: s.kills ?? 0 })),
  };
}

const pub = () => createSupabasePublic();
const live = () => hasSupabase();

export async function getLiveMatches(): Promise<Match[]> {
  if (isDemo()) return demo.live;
  if (!live()) return [];
  const { data } = await pub().from("arena_matches").select(MATCH_COLS).eq("status", "LIVE").order("started_at", { ascending: false });
  return (data ?? []).map(toMatch);
}

export async function getUpcomingMatches(): Promise<Match[]> {
  if (isDemo()) return demo.upcoming;
  if (!live()) return [];
  const { data } = await pub().from("arena_matches").select(MATCH_COLS).eq("status", "SCHEDULED").order("scheduled_for", { ascending: true, nullsFirst: false }).limit(50);
  return (data ?? []).map(toMatch);
}

export async function getResults(limit = 30): Promise<Match[]> {
  if (isDemo()) return demo.results;
  if (!live()) return [];
  const { data } = await pub().from("arena_matches").select(MATCH_COLS).eq("status", "ENDED").order("ended_at", { ascending: false }).limit(limit);
  return (data ?? []).map(toMatch);
}

export async function getMatch(id: string): Promise<Match | null> {
  if (isDemo()) return [...demo.live, ...demo.upcoming, ...demo.results].find((m) => m.id === id) ?? null;
  if (!live() || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data } = await pub().from("arena_matches").select(MATCH_COLS).eq("id", id).maybeSingle();
  return data ? toMatch(data) : null;
}

export type TimelineItem = { id: number; event_type: string; public_text: string | null; created_at: string };
export async function getTimeline(matchId: string): Promise<TimelineItem[]> {
  if (isDemo()) return demo.timeline;
  if (!live()) return [];
  const { data } = await pub().from("arena_match_timeline").select("id, event_type, public_text, created_at").eq("match_id", matchId).order("id", { ascending: false }).limit(100);
  return (data ?? []) as TimelineItem[];
}

export type MatchResult = { winner_crew_id: string | null; final_scores: Record<string, number>; verified: boolean; mvp_player_id: string | null };
export async function getResult(matchId: string): Promise<MatchResult | null> {
  if (isDemo()) return demo.result;
  if (!live()) return null;
  const { data } = await pub().from("arena_match_results").select("winner_crew_id, final_scores, verified, mvp_player_id").eq("match_id", matchId).maybeSingle();
  return (data as MatchResult) ?? null;
}

export type Game = { id: string; slug: string; name: string; tagline: string | null; hero_image: string | null; enabled: boolean };
export async function getGames(): Promise<Game[]> {
  if (!live()) return isDemo() ? demo.games : [];
  const { data } = await pub().from("arena_games").select("id, slug, name, tagline, hero_image, enabled").eq("enabled", true).order("name");
  return (data ?? []) as Game[];
}
export async function getGame(slug: string): Promise<Game | null> {
  return (await getGames()).find((g) => g.slug === slug) ?? null;
}

export type CrewWithStats = Crew & { wins: number; matches_played: number; total_score: number };
export async function getCrews(): Promise<CrewWithStats[]> {
  if (isDemo()) return demo.crews;
  if (!live()) return [];
  const { data } = await pub().from("arena_crews").select("id, slug, name, logo_url, stats:arena_crew_stats(wins, matches_played, total_score)").order("name");
  return (data ?? []).map((c: Row) => ({ id: c.id, slug: c.slug, name: c.name, logo_url: c.logo_url, wins: c.stats?.wins ?? 0, matches_played: c.stats?.matches_played ?? 0, total_score: Number(c.stats?.total_score ?? 0) }));
}
export async function getCrew(id: string) {
  return (await getCrews()).find((c) => c.id === id) ?? null;
}

export type PlayerStat = { id: string; display_name: string; matches_played: number; wins: number; mvps: number; total_score: number };
export async function getPlayer(id: string): Promise<PlayerStat | null> {
  if (!live() || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data } = await pub().from("arena_player_stats").select("id, display_name, matches_played, wins, mvps, total_score").eq("id", id).maybeSingle(); // RLS: approved profiles only
  return (data as PlayerStat) ?? null;
}

export type LeaderEntry = { rank: number; display_name?: string; name?: string; slug?: string; crew_id?: string; correct?: number; total?: number; wins?: number; matches?: number; total_score?: number };
export async function getLeaderboard(scope: "SPECTATOR_DAILY" | "SPECTATOR_SEASON" | "CREW_GLOBAL"): Promise<{ entries: LeaderEntry[]; generated_at: string | null }> {
  if (isDemo()) return demo.leaderboards[scope];
  if (!live()) return { entries: [], generated_at: null };
  const { data } = await pub().from("arena_leaderboards").select("entries, generated_at, period_key").eq("scope", scope).order("generated_at", { ascending: false }).limit(1).maybeSingle();
  return { entries: (data?.entries as LeaderEntry[]) ?? [], generated_at: data?.generated_at ?? null };
}

export type Tournament = { id: string; name: string; description: string | null; status: string; starts_at: string | null; ends_at: string | null; game_id: string };
export async function getTournaments(): Promise<Tournament[]> {
  if (isDemo()) return [];
  if (!live()) return [];
  const { data } = await pub().from("arena_tournaments").select("id, name, description, status, starts_at, ends_at, game_id").order("starts_at", { ascending: false });
  return (data ?? []) as Tournament[];
}
export async function getTournament(id: string) {
  return (await getTournaments()).find((t) => t.id === id) ?? null;
}

export type Broadcast = { id: string; provider: "youtube" | "twitch" | "other"; embed_url: string; is_live: boolean };
export async function getBroadcast(matchId: string): Promise<Broadcast | null> {
  if (!live()) return null;
  const { data } = await pub().from("arena_broadcasts").select("id, provider, embed_url, is_live").eq("match_id", matchId).order("is_live", { ascending: false }).limit(1).maybeSingle();
  return (data as Broadcast) ?? null;
}

export async function getFlags(): Promise<Record<string, boolean>> {
  const base = { predictions: true, live_scores: true, livestreams: true, wagering: false };
  if (!live()) return base;
  const { data } = await pub().from("arena_feature_flags").select("key, enabled");
  const out: Record<string, boolean> = { ...base };
  (data ?? []).forEach((f: Row) => (out[f.key] = f.enabled));
  out.wagering = false;
  return out;
}

// ───────── signed-in user data (RLS as the user) ─────────

export async function getUser() {
  if (!live()) return null;
  const sb = await createSupabaseServer();
  const { data } = await sb.auth.getUser();
  return data.user;
}

export async function isAdmin(): Promise<boolean> {
  const user = await getUser();
  if (!user) return false;
  const sb = await createSupabaseServer();
  const { data } = await sb.rpc("is_admin", { _user_id: user.id });
  return data === true;
}

export type MyPrediction = { id: string; match_id: string | null; tournament_id: string | null; type: string; choice: string; created_at: string; correct: boolean | null; resolved: boolean; match_title: string | null };
export async function getMyPredictions(limit = 100): Promise<MyPrediction[]> {
  if (!live()) return [];
  const sb = await createSupabaseServer();
  const { data } = await sb.from("arena_predictions")
    .select("id, match_id, tournament_id, type, choice, created_at, result:arena_prediction_results(correct), match:arena_matches(title, map)")
    .order("created_at", { ascending: false }).limit(limit);
  return (data ?? []).map((p: Row) => ({
    id: p.id, match_id: p.match_id, tournament_id: p.tournament_id, type: p.type, choice: p.choice, created_at: p.created_at,
    resolved: !!p.result, correct: p.result ? p.result.correct : null,
    match_title: p.match ? [p.match.title, p.match.map].filter(Boolean).join(" · ") : null,
  }));
}

export async function getMyPredictionFor(matchId: string, type = "MATCH_WINNER") {
  if (!live()) return null;
  const sb = await createSupabaseServer();
  const { data } = await sb.from("arena_predictions").select("id, choice").eq("match_id", matchId).eq("type", type).maybeSingle();
  return data as { id: string; choice: string } | null;
}

export type RobloxIdentity = { userId: number; username: string; displayName: string };
export type Dashboard = {
  displayName: string; avatarUrl: string | null; roblox: RobloxIdentity | null;
  accuracy: { correct: number; total: number; pct: number | null };
  standing: { scope: string; rank: number; correct: number; total: number }[];
  achievements: { id: string; name: string; description: string; unlocked_at: string | null }[];
  favoriteCrews: Crew[];
  unread: number;
};
export async function getDashboard(): Promise<Dashboard | null> {
  const user = await getUser();
  if (!user) return null;
  const sb = await createSupabaseServer();
  const [profile, results, standing, ach, mine, favs, unread, link] = await Promise.all([
    sb.from("arena_profiles").select("display_name, avatar_url").eq("user_id", user.id).maybeSingle(),
    sb.from("arena_prediction_results").select("correct").not("correct", "is", null),
    sb.rpc("arena_my_standing"),
    sb.from("arena_achievements").select("id, name, description").order("id"),
    sb.from("arena_user_achievements").select("achievement_id, unlocked_at"),
    sb.from("arena_favorites").select("target_id").eq("target_type", "CREW"),
    sb.from("arena_notifications").select("id", { count: "exact", head: true }).is("read_at", null),
    sb.from("arena_roblox_links").select("roblox_user_id, roblox_username, roblox_display_name").eq("user_id", user.id).not("roblox_user_id", "is", null).maybeSingle(),
  ]);
  const roblox: RobloxIdentity | null = link.data?.roblox_user_id ? { userId: Number(link.data.roblox_user_id), username: link.data.roblox_username, displayName: link.data.roblox_display_name ?? link.data.roblox_username } : null;
  const robloxAvatar = roblox ? await getAvatarHeadshot(roblox.userId) : null;
  const rows = (results.data ?? []) as { correct: boolean }[];
  const correct = rows.filter((r) => r.correct).length;
  const unlocked = new Map((mine.data ?? []).map((a: Row) => [a.achievement_id, a.unlocked_at]));
  const favIds = (favs.data ?? []).map((f: Row) => f.target_id);
  const favoriteCrews = favIds.length ? (((await pub().from("arena_crews").select("id, slug, name, logo_url").in("id", favIds)).data ?? []) as Crew[]) : [];
  return {
    displayName: profile.data?.display_name ?? "Spectator",
    avatarUrl: robloxAvatar,
    roblox,
    accuracy: { correct, total: rows.length, pct: rows.length ? Math.round((correct / rows.length) * 100) : null },
    standing: (standing.data ?? []) as Dashboard["standing"],
    achievements: (ach.data ?? []).map((a: Row) => ({ ...a, unlocked_at: unlocked.get(a.id) ?? null })) as Dashboard["achievements"],
    favoriteCrews,
    unread: unread.count ?? 0,
  };
}

export type Notification = { id: string; kind: string; title: string; body: string | null; href: string | null; read_at: string | null; created_at: string };
export async function getNotifications(limit = 50): Promise<Notification[]> {
  if (!live()) return [];
  const sb = await createSupabaseServer();
  const { data } = await sb.from("arena_notifications").select("id, kind, title, body, href, read_at, created_at").order("created_at", { ascending: false }).limit(limit);
  return (data ?? []) as Notification[];
}

/** Anonymous share of spectators per crew slug (0-100), or null when nobody has predicted yet. */
export async function getPredictionSplit(matchId: string): Promise<Record<string, number> | null> {
  if (isDemo()) return { alpha: 72, bravo: 28 };
  if (!hasSupabase()) return null;
  const { data } = await createSupabasePublic().from("arena_prediction_splits").select("choice, n").eq("match_id", matchId);
  const rows = (data ?? []) as { choice: string; n: number }[];
  const total = rows.reduce((a, r) => a + r.n, 0);
  if (!total) return null;
  return Object.fromEntries(rows.map((r) => [r.choice, Math.round((r.n / total) * 100)]));
}

/** Who the header shows: the Arena display name (same source as Profile) and the Roblox headshot when linked. */
export async function getIdentity(userId: string): Promise<{ displayName: string; avatarUrl: string | null } | null> {
  if (!live()) return null;
  const sb = await createSupabaseServer();
  const [p, l] = await Promise.all([
    sb.from("arena_profiles").select("display_name").eq("user_id", userId).maybeSingle(),
    sb.from("arena_roblox_links").select("roblox_user_id").eq("user_id", userId).not("roblox_user_id", "is", null).maybeSingle(),
  ]);
  const avatarUrl = l.data?.roblox_user_id ? await getAvatarHeadshot(Number(l.data.roblox_user_id)) : null;
  return p.data?.display_name ? { displayName: p.data.display_name, avatarUrl } : null;
}

export type RobloxLiveGame = { gameId: string; slug: string; name: string; placeId: number; playing: number | null; maxPlayers: number | null; visits: number | null };

/** Live player counts straight from Roblox's public Games API — real numbers, never invented. */
export async function getRobloxLive(): Promise<RobloxLiveGame[]> {
  if (!live()) return [];
  const { data } = await pub().from("arena_games").select("id, slug, name, roblox_place_id, roblox_universe_id").eq("enabled", true).not("roblox_place_id", "is", null);
  return Promise.all((data ?? []).map(async (g: Row) => {
    const placeId = Number(g.roblox_place_id);
    const universe = g.roblox_universe_id ? Number(g.roblox_universe_id) : await universeFromPlace(placeId);
    const [stats, servers] = await Promise.all([universe ? getGameLive(universe) : null, getPublicServers(placeId)]);
    // The server list updates faster than the game-level count, so prefer it; never show less than either source reports.
    const fromServers = servers ? servers.reduce((n, x) => n + x.playing, 0) : null;
    const playing = fromServers == null ? (stats?.playing ?? null) : Math.max(fromServers, stats?.playing ?? 0);
    return { gameId: g.id, slug: g.slug, name: g.name, placeId, playing, maxPlayers: stats?.maxPlayers ?? null, visits: stats?.visits ?? null };
  }));
}
