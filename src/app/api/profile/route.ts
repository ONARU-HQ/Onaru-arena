import { getUser } from "@/lib/data"; import { ok, fail } from "@/lib/api"; import { createSupabaseServer } from "@/lib/supabase/server";
export const dynamic = "force-dynamic";
export async function GET() {
  const user = await getUser();
  if (!user) return fail("unauthorized", 401);
  const sb = await createSupabaseServer();
  const { data } = await sb.from("arena_profiles").select("display_name, avatar_url, notifications_enabled").eq("user_id", user.id).maybeSingle();
  return ok({ id: user.id, ...data });   // email is intentionally not returned
}
