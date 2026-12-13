import { getMatch } from "@/lib/data"; import { ok, fail } from "@/lib/api"; import { connectionState } from "@/lib/match";
export const dynamic = "force-dynamic";
export const GET = async (_: Request, { params }: { params: Promise<{ id: string }> }) => {
  const m = await getMatch((await params).id);
  if (!m) return fail("not_found", 404);
  return ok({ match_id: m.id, status: m.status, connection: connectionState(m), remaining_seconds: m.remaining_seconds, human_players: m.human_players, ai_participants: m.ai_participants, last_event_at: m.last_event_at,
    scores: m.scores.map((s) => ({ crew: s.crew.slug, name: s.crew.name, score: s.score, objectives: s.objectives, kills: s.kills })) }, { cache: true });
};
