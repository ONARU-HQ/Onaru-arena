import { getLeaderboard } from "@/lib/data"; import { ok } from "@/lib/api";
export const dynamic = "force-dynamic";
export const GET = async () => {
  const [daily, season, crews] = await Promise.all([getLeaderboard("SPECTATOR_DAILY"), getLeaderboard("SPECTATOR_SEASON"), getLeaderboard("CREW_GLOBAL")]);
  return ok({ spectator_daily: daily, spectator_season: season, crews }, { cache: true });
};
