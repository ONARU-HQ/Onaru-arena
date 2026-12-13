import { createHash, timingSafeEqual } from "node:crypto";

const digest = (s: string) => createHash("sha256").update(s).digest();

/** Bearer token check. ONARU_TELEMETRY_SECRET may hold several comma-separated secrets for rotation. */
export function authorizeTelemetry(header: string | null, secretEnv = process.env.ONARU_TELEMETRY_SECRET): boolean {
  const secrets = (secretEnv ?? "").split(",").map((s) => s.trim()).filter((s) => s.length >= 16);
  if (!secrets.length || !header?.startsWith("Bearer ")) return false;
  const token = digest(header.slice(7).trim());
  let ok = false;
  for (const s of secrets) ok = timingSafeEqual(digest(s), token) || ok;
  return ok;
}
