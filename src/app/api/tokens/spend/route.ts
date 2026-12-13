import { z } from "zod";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { getUser } from "@/lib/data";
import { fail, ok } from "@/lib/api";
import { rateLimit } from "@/lib/rate-limit";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return fail("unauthorized", 401);
  if (!rateLimit(`spend:${user.id}`, 10, 60_000)) return fail("slow_down", 429);
  const p = z.object({ perk_id: z.string().uuid() }).safeParse(await req.json().catch(() => null));
  if (!p.success) return fail("invalid", 422);
  const { data, error } = await createSupabaseAdmin().rpc("arena_spend_tokens", { p_user: user.id, p_perk: p.data.perk_id });
  if (error) return fail("could_not_spend", 500);
  if ((data as any).error) return fail((data as any).error, 409);
  return ok(data);
}
