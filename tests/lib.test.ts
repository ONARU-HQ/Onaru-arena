import { describe, it, expect } from "vitest";
import { safeNext } from "../src/lib/safe-redirect";
import { telemetrySchema, checkSkew } from "../src/lib/telemetry/schema";
import { authorizeTelemetry } from "../src/lib/telemetry/auth";
import { connectionState, clock, shares, predictionsOpen } from "../src/lib/match";
import { rateLimit } from "../src/lib/rate-limit";

describe("safeNext (open redirect protection)", () => {
  it("allows approved internal paths", () => {
    expect(safeNext("/live/abc")).toBe("/live/abc");
    expect(safeNext("/predict/abc?x=1")).toBe("/predict/abc?x=1");
    expect(safeNext("/")).toBe("/");
  });
  it.each(["//evil.com", "https://evil.com", "/\\evil.com", "javascript:alert(1)", "/admin", "/api/internal/events", "/%0d%0aSet-Cookie:x", "///evil.com"])(
    "rejects %s", (bad) => expect(safeNext(bad)).toBe("/dashboard"));
  it("falls back when empty", () => expect(safeNext(null, "/")).toBe("/"));
});

describe("telemetry schema", () => {
  const snapshot = {
    schema_version: 1, event_id: "evt-unique-id", event_type: "MATCH_SNAPSHOT", game_id: "OMO_RUN", match_id: "match-000021",
    server_id: "roblox-job-id", sequence: 42, map: "Rivermont", status: "LIVE", remaining_seconds: 504, human_players: 12, ai_participants: 20,
    crews: [{ crew_id: "alpha", name: "Crew Alpha", score: 3400 }, { crew_id: "bravo", name: "Crew Bravo", score: 2800 }],
  };
  it("accepts the PRD example payload", () => expect(telemetrySchema.safeParse(snapshot).success).toBe(true));
  it("rejects negative scores, bad crew ids and unknown types", () => {
    expect(telemetrySchema.safeParse({ ...snapshot, crews: [{ crew_id: "alpha", score: -1 }] }).success).toBe(false);
    expect(telemetrySchema.safeParse({ ...snapshot, crews: [{ crew_id: "Alpha;drop", score: 1 }] }).success).toBe(false);
    expect(telemetrySchema.safeParse({ ...snapshot, event_type: "NOPE" }).success).toBe(false);
  });
  it("strips unknown fields (no personal data pass-through)", () => {
    const r = telemetrySchema.parse({ ...snapshot, email: "a@b.c", player_names: ["x"] });
    expect(r).not.toHaveProperty("email");
    expect(r).not.toHaveProperty("player_names");
  });
  it("keeps human and AI counts separate", () => {
    const r = telemetrySchema.parse(snapshot) as any;
    expect(r.human_players).toBe(12);
    expect(r.ai_participants).toBe(20);
  });
  it("enforces clock skew only when sent_at is present", () => {
    const now = Date.now();
    expect(checkSkew(undefined, now)).toBe(true);
    expect(checkSkew(new Date(now - 10_000).toISOString(), now)).toBe(true);
    expect(checkSkew(new Date(now - 600_000).toISOString(), now)).toBe(false);
  });
});

describe("telemetry auth", () => {
  const secret = "s3cret-token-0123456789";
  it("accepts a valid bearer token and rotated secrets", () => {
    expect(authorizeTelemetry(`Bearer ${secret}`, secret)).toBe(true);
    expect(authorizeTelemetry(`Bearer ${secret}`, `new-secret-abcdefghij,${secret}`)).toBe(true);
  });
  it("rejects missing, wrong, or unconfigured secrets", () => {
    expect(authorizeTelemetry(null, secret)).toBe(false);
    expect(authorizeTelemetry("Bearer nope", secret)).toBe(false);
    expect(authorizeTelemetry(`Bearer ${secret}`, "")).toBe(false);
    expect(authorizeTelemetry(`Bearer short`, "short")).toBe(false); // secrets < 16 chars are refused
  });
});

describe("match helpers", () => {
  const now = Date.parse("2026-12-13T12:00:00Z");
  it("marks LIVE matches stale after 60s without events", () => {
    expect(connectionState({ status: "LIVE", last_event_at: "2026-12-13T11:59:30Z" }, now)).toBe("OK");
    expect(connectionState({ status: "LIVE", last_event_at: "2026-12-13T11:58:50Z" }, now)).toBe("STALE");
    expect(connectionState({ status: "LIVE", last_event_at: null }, now)).toBe("STALE");
    expect(connectionState({ status: "ENDED", last_event_at: "2026-12-13T10:00:00Z" }, now)).toBe("NA");
  });
  it("formats clocks and shares", () => {
    expect(clock(504)).toBe("08:24");
    expect(clock(null)).toBe("--:--");
    const c = { id: "", slug: "", name: "", logo_url: null };
    expect(shares([{ crew: c, score: 3400, objectives: 0 }, { crew: c, score: 2800, objectives: 0 }])).toEqual([55, 45]);
  });
  it("closes predictions after the cutoff", () => {
    expect(predictionsOpen({ status: "LIVE", predictions_close_at: "2026-12-13T12:01:00Z" }, now)).toBe(true);
    expect(predictionsOpen({ status: "LIVE", predictions_close_at: "2026-12-13T11:59:00Z" }, now)).toBe(false);
    expect(predictionsOpen({ status: "ENDED", predictions_close_at: null }, now)).toBe(false);
  });
});

describe("rate limit", () => {
  it("blocks after the limit within the window", () => {
    const t = 1_000_000;
    for (let i = 0; i < 3; i++) expect(rateLimit("k", 3, 1000, t + i)).toBe(true);
    expect(rateLimit("k", 3, 1000, t + 10)).toBe(false);
    expect(rateLimit("k", 3, 1000, t + 5000)).toBe(true);
  });
});
