import { createSupabaseServer } from "@/lib/supabase/server";
import { getUser } from "@/lib/data";
import { fail, ok } from "@/lib/api";
export const dynamic = "force-dynamic";
export async function GET() {
  const user = await getUser();
  if (!user) return fail("unauthorized", 401);
  const sb = await createSupabaseServer();
  const [w, l] = await Promise.all([
    sb.from("arena_token_wallets").select("balance").eq("user_id", user.id).maybeSingle(),
    sb.from("arena_token_ledger").select("id, kind, amount, balance_after, note, created_at").order("id", { ascending: false }).limit(50),
  ]);
  return ok({ balance: Number(w.data?.balance ?? 0), ledger: l.data ?? [] });
}
