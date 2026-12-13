import { createSupabaseServer } from "@/lib/supabase/server";
import { getUser } from "@/lib/data";
import { fail, ok } from "@/lib/api";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return fail("unauthorized", 401);
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!/^[0-9a-f-]{36}$/.test(id)) return fail("invalid", 422);
  const { data } = await (await createSupabaseServer()).from("arena_token_orders").select("status").eq("id", id).maybeSingle();  // RLS: own orders only
  return data ? ok({ status: data.status }) : fail("not_found", 404);
}
