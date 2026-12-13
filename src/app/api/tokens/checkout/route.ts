import { z } from "zod";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { getUser } from "@/lib/data";
import { fail, ok } from "@/lib/api";
import { appUrl } from "@/lib/env";
import { createTrysaCheckout } from "@/lib/trysa/payments";
import { rateLimit } from "@/lib/rate-limit";
export const dynamic = "force-dynamic";

const body = z.object({ amount_ngn: z.number().int().positive().max(1_000_000) });

export async function POST(req: Request) {
  const user = await getUser();
  if (!user || !user.email) return fail("unauthorized", 401);
  if (!rateLimit(`checkout:${user.id}`, 5, 60_000)) return fail("slow_down", 429);
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail("invalid_amount", 422);

  const db = createSupabaseAdmin();
  const { data, error } = await db.rpc("arena_create_token_order", {
    p_user: user.id, p_ngn_kobo: parsed.data.amount_ngn * 100,
    p_require_verified: process.env.ARENA_REQUIRE_ID_VERIFICATION !== "false",
  });
  if (error) return fail("could_not_start", 500);
  if ((data as any).error) return fail((data as any).error, 403);
  const order = data as { order_id: string; tokens: number };

  try {
    const c = await createTrysaCheckout({
      reference: order.order_id, amount_kobo: parsed.data.amount_ngn * 100, currency: "NGN", email: user.email,
      callback_url: `${appUrl()}/wallet/return?order=${order.order_id}`,
      metadata: { product: "arena_tokens", order_id: order.order_id, user_id: user.id },
    });
    await db.rpc("arena_attach_checkout", { p_order: order.order_id, p_provider_ref: c.provider_ref, p_url: c.checkout_url });
    return ok({ checkout_url: c.checkout_url, tokens: order.tokens });
  } catch {
    await db.rpc("arena_mark_order", { p_order: order.order_id, p_status: "FAILED" });
    return fail("payment_provider_unavailable", 502);
  }
}
