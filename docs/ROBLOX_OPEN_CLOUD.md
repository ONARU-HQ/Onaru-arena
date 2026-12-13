# Roblox integration

Roblox Open Cloud **cannot read live server state**, so Arena uses two channels:

| Direction | Mechanism | Used for |
|---|---|---|
| Game server → Arena | `HttpService:RequestAsync` to `/api/internal/events` with `Authorization: Bearer <secret>` | Scores, timer, player counts, highlights, heartbeats |
| Arena → game server | Open Cloud `POST /cloud/v2/universes/{id}:publishMessage` → `MessagingService` | Commands (`REQUEST_SNAPSHOT`, announcements) |
| Arena → Roblox | Open Cloud `GET /cloud/v2/universes/{id}` | Verify the configured universe is real |

## Setup checklist (Yomi / Roblox owner)
1. Game Settings → Security → **Allow HTTP Requests** on.
2. Creator Hub → Secrets: create `ONARU_TELEMETRY_SECRET` (≥16 random chars). Put the same value in Vercel as `ONARU_TELEMETRY_SECRET`. For rotation, Vercel accepts a comma-separated list (new,old).
3. Creator Hub → API Keys: create a key with scope `universe-messaging-service:publish` (and `universe:read` if offered) restricted to the OMO RUN experience and Arena's server IPs if you can. Store as `ROBLOX_OPEN_CLOUD_API_KEY` in Vercel — never in code or the repo.
4. Admin → set the OMO RUN **Universe ID** and **Place ID**.
5. Drop `roblox/OnaruTelemetryService.lua` into ServerScriptService, call `T.start()` once and hook your MatchManager / ScoreManager as shown in the file header.
6. Run a private test server, then confirm the match appears in `/admin/servers` and `/admin/matches`.

## Reliability rules (implemented)
- Every event has a unique `event_id` (retries reuse it → server dedupes) and a per-match `sequence` (out-of-order events are dropped).
- A match with no event for 60 s is shown as **Interrupted**; the sweeper later closes dead matches.
- Cadence: score 2–5 s, players 5 s, timer 10 s, heartbeat 15 s, snapshot 30 s.
- Rate limit 60 req / 10 s per server; 32 KB body cap; ±120 s clock skew.

## Never send
Usernames, user ids, chat, avatars, or anything about individual players. Crew aggregates only.

## Scheduler for the sweeper
`POST https://arena.onaru.app/api/internal/sweep` with `Authorization: Bearer $ARENA_CRON_SECRET` every minute. Use a Zapier schedule (Yomi's preference), Supabase pg_cron, or Vercel Cron (Pro plan only; not in `vercel.json` because per-minute crons fail Hobby deploys).
