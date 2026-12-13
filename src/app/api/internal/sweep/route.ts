import { NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "node:crypto";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { getUniverse, publishCommand } from "@/lib/roblox/openCloud";

export const dynamic = "force-dynamic";
const d = (s: string) => createHash("sha256").update(s).digest();

/** Scheduled (Zapier / Vercel Cron / pg_cron): marks silent servers OFFLINE, asks stale matches' servers
 *  for a fresh snapshot via Roblox Open Cloud, and verifies configured universes. */
export async function POST(req: Request) {
  const secret = process.env.ARENA_CRON_SECRET ?? "";
  const given = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
  if (secret.length < 16 || !timingSafeEqual(d(secret), d(given))) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const db = createSupabaseAdmin();
  const cutoff = new Date(Date.now() - 60_000).toISOString();
  const report: Record<string, unknown> = {};

  const offline = await db.from("arena_servers").update({ status: "OFFLINE" }).eq("status", "ONLINE").lt("last_heartbeat_at", cutoff).select("id");
  report.serversMarkedOffline = offline.data?.length ?? 0;

  const stale = await db.from("arena_matches").select("id, game_id, external_match_id").eq("status", "LIVE").lt("last_event_at", cutoff);
  const games = await db.from("arena_games").select("id, roblox_universe_id").not("roblox_universe_id", "is", null);
  const universeByGame = new Map((games.data ?? []).map((g) => [g.id as string, g.roblox_universe_id as number]));
  let pings = 0;
  const errors: string[] = [];
  if (process.env.ROBLOX_OPEN_CLOUD_API_KEY) {
    for (const m of stale.data ?? []) {
      const uni = universeByGame.get(m.game_id as string);
      if (!uni) continue;
      try {
        await publishCommand(uni, { cmd: "REQUEST_SNAPSHOT", matchId: m.external_match_id as string });
        pings++;
      } catch (e) {
        errors.push((e as Error).message);
      }
    }
    for (const [gameId, uni] of universeByGame) {
      try {
        const u = await getUniverse(uni);
        report[`universe:${gameId}`] = u.displayName ?? "ok";
      } catch (e) {
        errors.push(`${gameId}: ${(e as Error).message}`);
      }
    }
  } else {
    report.openCloud = "skipped (ROBLOX_OPEN_CLOUD_API_KEY not set)";
  }
  report.staleMatches = stale.data?.length ?? 0;
  report.snapshotRequests = pings;
  if (errors.length) report.errors = errors.slice(0, 5);
  return NextResponse.json(report);
}
