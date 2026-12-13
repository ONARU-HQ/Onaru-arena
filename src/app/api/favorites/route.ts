import { z } from "zod";
import { createSupabaseServer } from "@/lib/supabase/server";
import { ok, fail } from "@/lib/api";
import { getUser } from "@/lib/data";

export const dynamic = "force-dynamic";
const body = z.object({ target_type: z.enum(["CREW", "PLAYER"]), target_id: z.string().uuid() });

async function handle(req: Request, mode: "add" | "remove") {
  const user = await getUser();
  if (!user) return fail("unauthorized", 401);
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail("invalid_payload");
  const sb = await createSupabaseServer();
  const q = mode === "add"
    ? sb.from("arena_favorites").upsert({ user_id: user.id, ...parsed.data }, { onConflict: "user_id,target_type,target_id", ignoreDuplicates: true })
    : sb.from("arena_favorites").delete().eq("target_type", parsed.data.target_type).eq("target_id", parsed.data.target_id);
  const { error } = await q;
  return error ? fail("could_not_save", 500) : ok({ status: mode === "add" ? "following" : "unfollowed" });
}
export const POST = (r: Request) => handle(r, "add");
export const DELETE = (r: Request) => handle(r, "remove");
