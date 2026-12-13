import { NextResponse } from "next/server";
import { authorizeTelemetry } from "./auth";
import { checkSkew, MAX_BODY_BYTES, telemetrySchema, type TelemetryType } from "./schema";
import { rateLimit } from "@/lib/rate-limit";
import { createSupabaseAdmin } from "@/lib/supabase/server";

const json = (body: object, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/**
 * Shared pipeline for every /api/internal/* telemetry endpoint:
 * server auth → size cap → schema validation → clock-skew check → rate limit → atomic DB ingest
 * (event dedupe + sequence validation happen inside arena_ingest_event).
 */
export async function handleTelemetry(req: Request, allowed: TelemetryType[]) {
  if (!authorizeTelemetry(req.headers.get("authorization"))) return json({ error: "unauthorized" }, 401);

  const raw = await req.text();
  if (Buffer.byteLength(raw) > MAX_BODY_BYTES) return json({ error: "payload_too_large" }, 413);

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: "invalid_json" }, 400);
  }

  const parsed = telemetrySchema.safeParse(body);
  if (!parsed.success) return json({ error: "invalid_payload", issues: parsed.error.issues.slice(0, 5).map((i) => ({ path: i.path.join("."), message: i.message })) }, 400);
  const event = parsed.data;
  if (!allowed.includes(event.event_type)) return json({ error: "event_type_not_allowed_here" }, 400);
  if (!checkSkew(event.sent_at)) return json({ error: "stale_timestamp" }, 400);
  if (!rateLimit(`tm:${event.server_id}`, 60, 10_000)) return json({ error: "rate_limited" }, 429);
  if (process.env.ARENA_LIVE_SCORES_ENABLED === "false") return json({ status: "ignored", reason: "live_scores_disabled" });

  const { data, error } = await createSupabaseAdmin().rpc("arena_ingest_event", { p: event });
  if (error) {
    console.error("arena_ingest_event failed", error.message);
    return json({ error: "ingest_failed" }, 500); // 5xx => Roblox side retries with the same event_id (safe: deduped)
  }
  const status = (data as { status?: string } | null)?.status;
  return json(data as object, status === "rejected" ? 422 : 200);
}
