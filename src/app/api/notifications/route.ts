import { createSupabaseServer } from "@/lib/supabase/server"; import { ok, fail } from "@/lib/api"; import { getUser } from "@/lib/data";
export const dynamic = "force-dynamic";
/** Mark all of the signed-in user's notifications as read. */
export async function POST() {
  const user = await getUser();
  if (!user) return fail("unauthorized", 401);
  const sb = await createSupabaseServer();
  await sb.from("arena_notifications").update({ read_at: new Date().toISOString() }).eq("user_id", user.id).is("read_at", null);
  return ok({ status: "ok" });
}
