import { z } from "zod";
import { createSupabaseServer, createSupabasePublic } from "@/lib/supabase/server";
import { ok, fail } from "@/lib/api";
import { getUser } from "@/lib/data";
import { ensureArenaProfile } from "@/lib/profile";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
const body = z.object({
  match_id: z.string().uuid(),
  type: z.enum(["MATCH_WINNER", "OBJECTIVE_LEADER", "FINAL_RANKING", "MVP"]),
  choice: z.string().min(1).max(80),
});
const CREW_TYPES = ["MATCH_WINNER", "OBJECTIVE_LEADER", "FINAL_RANKING"];
const DB_ERRORS = ["predictions_closed", "predictions_disabled", "prediction_rate_limited", "match_not_found", "prediction_already_resolved"];

/** Free spectator prediction. No currency, points or stake is accepted anywhere in this payload. */
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return fail("unauthorized", 401);
  if (!rateLimit(`pred:${user.id}`, 20, 60_000)) return fail("prediction_rate_limited", 429);
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail("invalid_payload");
  const { match_id, type, choice } = parsed.data;

  if (CREW_TYPES.includes(type)) {
    const { data } = await createSupabasePublic().from("arena_match_scores").select("crew:arena_crews(slug)").eq("match_id", match_id);
    const slugs = (data ?? []).map((r: any) => r.crew?.slug);
    if (!slugs.length) return fail("crews_not_set", 409);
    if (!slugs.includes(choice)) return fail("invalid_choice");
  }

  const sb = await createSupabaseServer();
  await ensureArenaProfile(sb, user);
  const { data: existing } = await sb.from("arena_predictions").select("id").eq("match_id", match_id).eq("type", type).maybeSingle();
  const { error } = existing
    ? await sb.from("arena_predictions").update({ choice }).eq("id", existing.id)
    : await sb.from("arena_predictions").insert({ user_id: user.id, match_id, type, choice });
  if (error) {
    const code = DB_ERRORS.find((c) => error.message.includes(c));
    return fail(code ?? "could_not_save", code ? 409 : 500);   // cutoff is enforced here AND by a database trigger
  }
  return ok({ status: existing ? "updated" : "created" });
}
