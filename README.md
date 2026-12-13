# ONARU ARENA

Live gaming and spectator platform — `arena.onaru.app`. Next.js 15 · Supabase (shared ONARU OS project) · Vercel · Roblox Open Cloud.

## Run locally
```bash
cp .env.example .env.local     # fill in Supabase + secrets (never commit)
npm install
ARENA_DEMO_MODE=true npm run dev   # labelled demo fixtures, no database needed
npm test                           # 53 tests (runs the real migration in PGlite)
```
`ARENA_DEMO_MODE` is ignored when `VERCEL_ENV=production` — production never shows fake data; empty states are shown instead.

## Layout
- `supabase/migrations/` — 20 `arena_*` tables, RLS, ingest/resolve functions
- `src/app/api/internal/*` — telemetry endpoints (Bearer secret, zod, dedupe, rate limit)
- `src/app/admin/*` — role-gated console (flags, matches, servers, audit)
- `roblox/OnaruTelemetryService.lua` — game-side sender
- `docs/` — AUTH.md, ROBLOX_OPEN_CLOUD.md

## Scope
Predictions are free. Wagering is out of scope and locked off. Naira → ONARU token purchases (perks only, via TRYSA/Paystack) are built but closed until you set a rate — see docs/PAYMENTS.md.

## Go-live (each needs Yomi's approval — nothing here has been applied)
1. Create `ONARU-HQ/onaru-arena`, push this repo.
2. Apply `supabase/migrations/20261213000001_arena_core.sql` to the shared Supabase project (review first; it only adds `arena_*` objects and guards on `public.is_admin`).
3. Vercel project + `arena.onaru.app` domain; set env vars from `.env.example`.
4. Supabase redirect URLs (docs/AUTH.md).
5. Roblox secret + Open Cloud key (docs/ROBLOX_OPEN_CLOUD.md); schedule the sweeper.
6. Real end-to-end test with a private OMO RUN server.
