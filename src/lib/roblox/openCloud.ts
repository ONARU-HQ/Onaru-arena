/**
 * Roblox Open Cloud client (server only).
 * Open Cloud cannot read live server state — scores arrive from the game servers via HttpService
 * (see roblox/OnaruTelemetryService.lua). Open Cloud is used for:
 *   1. verifying the configured universe (GET /cloud/v2/universes/{id})
 *   2. pushing commands to live servers (POST /cloud/v2/universes/{id}:publishMessage → MessagingService)
 */
const BASE = "https://apis.roblox.com";

function key() {
  const k = process.env.ROBLOX_OPEN_CLOUD_API_KEY;
  if (!k) throw new Error("ROBLOX_OPEN_CLOUD_API_KEY is not configured");
  return k;
}

export type RobloxUniverse = { path: string; displayName?: string; visibility?: string; updateTime?: string };

export async function getUniverse(universeId: number | string, fetcher: typeof fetch = fetch): Promise<RobloxUniverse> {
  const res = await fetcher(`${BASE}/cloud/v2/universes/${encodeURIComponent(String(universeId))}`, {
    headers: { "x-api-key": key() },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Roblox universe lookup failed: ${res.status}`);
  return (await res.json()) as RobloxUniverse;
}

export type ArenaCommand =
  | { cmd: "REQUEST_SNAPSHOT"; matchId?: string }
  | { cmd: "ANNOUNCE"; text: string };

/** Messaging payloads are limited to ~1KB; we keep commands tiny and never put secrets in them. */
export async function publishCommand(universeId: number | string, command: ArenaCommand, fetcher: typeof fetch = fetch) {
  const message = JSON.stringify(command);
  if (message.length > 900) throw new Error("Command too large for MessagingService");
  const res = await fetcher(`${BASE}/cloud/v2/universes/${encodeURIComponent(String(universeId))}:publishMessage`, {
    method: "POST",
    headers: { "x-api-key": key(), "Content-Type": "application/json" },
    body: JSON.stringify({ topic: process.env.ROBLOX_MESSAGING_TOPIC ?? "onaru-arena-commands", message }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Roblox publishMessage failed: ${res.status}`);
}
