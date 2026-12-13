import { createSupabaseAdmin } from "@/lib/supabase/server";
import { fail, ok } from "@/lib/api";
import { paymentEvent, verifyWebhook } from "@/lib/trysa/payments";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const raw = await req.text();
  if (raw.length > 8192) return fail("too_large", 413);
  if (!verifyWebhook(req.headers.get("x-trysa-signature"), raw)) return fail("unauthorized", 401);
  const parsed = paymentEvent.safeParse(JSON.parse(raw || "{}"));
  if (!parsed.success) return fail("invalid_event", 422);
  const ev = parsed.data, db = createSupabaseAdmin();

  if (ev.type === "payment.succeeded") {
    const { data, error } = await db.rpc("arena_credit_order", { p_order: ev.order_id, p_provider_ref: ev.provider_ref, p_paid_kobo: ev.amount_kobo, p_currency: ev.currency });
    if (error) return fail("processing_error", 500);          // 5xx → TRYSA retries; the RPC is idempotent
    return ok({ received: true, result: (data as any)?.status });
  }
  if (ev.type === "payment.failed") {
    await db.rpc("arena_mark_order", { p_order: ev.order_id, p_status: "FAILED" });
    return ok({ received: true });
  }
  await db.rpc("arena_mark_verified", { p_user: ev.user_id, p_ref: ev.verification_ref });
  return ok({ received: true });
}
