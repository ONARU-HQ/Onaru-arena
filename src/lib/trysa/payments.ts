import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

/**
 * Arena ↔ TRYSA payment contract (PROPOSED — align with TRYSA's real TrysPay endpoints before go-live).
 * Arena never holds a Paystack key or card data. TRYSA creates the Paystack checkout, verifies the charge
 * with Paystack, then tells Arena with a signed webhook.
 */

export type CheckoutRequest = { reference: string; amount_kobo: number; currency: "NGN"; email: string; callback_url: string; metadata: { product: "arena_tokens"; order_id: string; user_id: string } };
export type CheckoutResponse = { provider_ref: string; checkout_url: string };

export async function createTrysaCheckout(req: CheckoutRequest): Promise<CheckoutResponse> {
  const url = process.env.TRYSA_PAYMENTS_URL, key = process.env.TRYSA_PAYMENTS_KEY;
  if (!url || !key) throw new Error("trysa_not_configured");
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}`, "Idempotency-Key": req.reference },
    body: JSON.stringify(req),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`trysa_${res.status}`);
  const j = z.object({ provider_ref: z.string().min(3).max(120), checkout_url: z.string().url() }).parse(await res.json());
  if (new URL(j.checkout_url).protocol !== "https:") throw new Error("trysa_bad_url");
  return j;
}

// ── inbound webhook from TRYSA ────────────────────────────────────────────────
export const MAX_WEBHOOK_SKEW_S = 300;

export const paymentEvent = z.discriminatedUnion("type", [
  z.object({ type: z.literal("payment.succeeded"), order_id: z.string().uuid(), provider_ref: z.string().min(3).max(120), amount_kobo: z.number().int().positive(), currency: z.string().length(3) }),
  z.object({ type: z.literal("payment.failed"), order_id: z.string().uuid(), provider_ref: z.string().min(3).max(120).optional() }),
  z.object({ type: z.literal("identity.verified"), user_id: z.string().uuid(), verification_ref: z.string().min(3).max(120) }),
]);
export type PaymentEvent = z.infer<typeof paymentEvent>;

const sign = (secret: string, ts: string, body: string) => createHmac("sha256", secret).update(`${ts}.${body}`).digest("hex");

/** Header format: `t=<unix seconds>,v1=<hex hmac of "t.body">`. Secrets may be comma-separated for rotation. */
export function verifyWebhook(header: string | null, rawBody: string, secretEnv = process.env.TRYSA_WEBHOOK_SECRET, now = Date.now()): boolean {
  const secrets = (secretEnv ?? "").split(",").map((s) => s.trim()).filter((s) => s.length >= 24);
  if (!secrets.length || !header) return false;
  const parts = Object.fromEntries(header.split(",").map((p) => p.trim().split("=") as [string, string]));
  const ts = parts.t, sig = parts.v1;
  if (!ts || !sig || !/^\d{9,12}$/.test(ts) || !/^[a-f0-9]{64}$/.test(sig)) return false;
  if (Math.abs(now / 1000 - Number(ts)) > MAX_WEBHOOK_SKEW_S) return false;
  let ok = false;
  for (const s of secrets) ok = timingSafeEqual(Buffer.from(sign(s, ts, rawBody)), Buffer.from(sig)) || ok;
  return ok;
}
export const signWebhook = sign;
