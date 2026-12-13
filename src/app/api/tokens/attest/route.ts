import { createSupabaseAdmin } from "@/lib/supabase/server";
import { getUser } from "@/lib/data";
import { fail, ok } from "@/lib/api";
export const dynamic = "force-dynamic";

/** Self-declaration of 18+. Identity verification is separate and only ever set by a signed TRYSA event. */
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return fail("unauthorized", 401);
  const body = await req.json().catch(() => ({}));
  if (body?.over18 !== true) return fail("must_confirm_18", 422);
  await createSupabaseAdmin().from("arena_age_attestations").upsert({ user_id: user.id }, { onConflict: "user_id", ignoreDuplicates: true });
  return ok({ attested: true });
}
