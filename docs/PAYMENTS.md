# Naira → ONARU token purchases (perks only)

**Decision (Yomi, 13 Dec 2026):** perks only · paid through TRYSA/TrysPay (Paystack) · 18+ and identity-verified buyers.

## What tokens are
An **in-app ONARU balance** in Arena's database. Buyers spend it on perks. It cannot be staked on predictions, won, transferred, withdrawn or sold — the ledger has no such entry types (enforced by a DB constraint and tested). Predictions stay free; the `wagering` flag stays locked off.
Tokens are **not** delivered on-chain. Sending ONARU to a wallet or trading it externally is a separate regulated step and was not chosen.

## Flow
1. Buyer ticks "I am 18+" → `arena_age_attestations`.
2. TRYSA verifies identity and sends a signed `identity.verified` event → `verified_at` set. (Skipped only if `ARENA_REQUIRE_ID_VERIFICATION=false`. Don't.)
3. Buyer enters ₦ amount → `POST /api/tokens/checkout` → Arena creates a PENDING order, **locking the rate**, then asks TRYSA to create a Paystack checkout.
4. Buyer pays on Paystack. TRYSA verifies the charge with Paystack.
5. TRYSA calls `POST /api/internal/payments/webhook` (signed). Arena credits the wallet **once** (idempotent), checks amount and currency match the order exactly, and notifies the buyer.

Arena holds no Paystack key and sees no card data.

## Contract TRYSA must implement (proposed — not yet built on the TRYSA side)
**Arena → TRYSA** `POST $TRYSA_PAYMENTS_URL`, `Authorization: Bearer $TRYSA_PAYMENTS_KEY`, `Idempotency-Key: <order_id>`
```json
{ "reference":"<order_id>", "amount_kobo":200000, "currency":"NGN", "email":"buyer@…",
  "callback_url":"https://arena.onaru.app/wallet/return?order=<order_id>",
  "metadata":{"product":"arena_tokens","order_id":"…","user_id":"…"} }
```
→ `{ "provider_ref":"…", "checkout_url":"https://checkout.paystack.com/…" }` (https only)

**TRYSA → Arena** `POST /api/internal/payments/webhook`
Header `X-TRYSA-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<raw body>">` with `TRYSA_WEBHOOK_SECRET` (≥24 chars; comma-separate to rotate). ±5 min window.
Events:
- `{"type":"payment.succeeded","order_id","provider_ref","amount_kobo","currency":"NGN"}` — send only after verifying with Paystack. Return 2xx on success; Arena returns 5xx on a processing error so TRYSA should retry (safe: idempotent).
- `{"type":"payment.failed","order_id"}`
- `{"type":"identity.verified","user_id","verification_ref"}`

## Before opening to the public (needs Yomi)
1. **Set the rate** in Admin → Tokens (ONARU per ₦1). Nothing is hard-coded; purchases stay closed until it is set. ONARU's Base pool is thin, so decide how the fixed rate relates to the market price.
2. Defaults I chose, change them freely: min ₦1,000, max ₦50,000 per order, ₦100,000 per user per day.
3. Turn on the `token_purchases` flag in Admin.
4. **Take legal advice first.** Selling a token to the public for Naira may fall under Nigeria's SEC digital-asset rules, and you need a Paystack account that allows this business type (your Paystack is not yet a Registered Business). Kept perks-only, we avoided NLRC gambling licensing, but that holds only while tokens can't be staked or won.
5. Create perks in Admin → Perks (new perks start switched off). Buying deducts tokens and records the spend; delivering the perk itself is manual for now.
