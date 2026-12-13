import { z } from "zod";

const id = (max = 100) => z.string().min(1).max(max).regex(/^[\w.:-]+$/);
const nn = (max: number) => z.number().int().min(0).max(max);

const crew = z.object({
  crew_id: z.string().regex(/^[a-z0-9_-]{1,40}$/),
  name: z.string().min(1).max(60).optional(),
  score: nn(100_000_000),
  objectives: nn(10_000).optional(),
  kills: nn(100_000).optional(),
});

const base = {
  schema_version: z.literal(1),
  event_id: id().min(6),
  game_id: z.string().regex(/^[A-Z0-9_]{2,40}$/),
  server_id: id(),
  place_id: z.union([z.number().int().positive(), z.string().regex(/^\d{1,15}$/)]).optional(),
  sent_at: z.string().datetime().optional(),
};
const matchBase = {
  ...base,
  match_id: id(),
  sequence: nn(2_000_000_000),
  map: z.string().max(60).optional(),
  title: z.string().max(80).optional(),
  remaining_seconds: nn(86_400).optional(),
  human_players: nn(200).optional(),
  ai_participants: nn(500).optional(),
};
const crews = z.array(crew).min(1).max(8);
const t = <T extends string>(x: T) => z.literal(x);

export const telemetrySchema = z.discriminatedUnion("event_type", [
  z.object({ ...base, event_type: t("SERVER_REGISTER"), human_players: nn(200).optional(), ai_participants: nn(500).optional() }),
  z.object({ ...base, event_type: t("HEARTBEAT"), human_players: nn(200).optional(), ai_participants: nn(500).optional() }),
  z.object({ ...matchBase, event_type: t("MATCH_INIT"), crews: crews.optional() }),
  z.object({ ...matchBase, event_type: t("MATCH_START"), crews: crews.optional() }),
  z.object({ ...matchBase, event_type: t("SCORE_UPDATE"), crews }),
  z.object({ ...matchBase, event_type: t("PLAYER_COUNT") }),
  z.object({ ...matchBase, event_type: t("TIMER_SYNC") }),
  z.object({ ...matchBase, event_type: t("HIGHLIGHT"), text: z.string().min(1).max(300) }),
  z.object({ ...matchBase, event_type: t("MATCH_SNAPSHOT"), status: z.enum(["SCHEDULED", "LIVE"]).optional(), crews }),
  z.object({ ...matchBase, event_type: t("MATCH_END"), crews }),
]);

export type TelemetryEvent = z.infer<typeof telemetrySchema>;
export type TelemetryType = TelemetryEvent["event_type"];

export const MAX_SKEW_MS = 120_000;
export const MAX_BODY_BYTES = 32 * 1024;

export function checkSkew(sentAt: string | undefined, now = Date.now()): boolean {
  if (!sentAt) return true;
  return Math.abs(now - Date.parse(sentAt)) <= MAX_SKEW_MS;
}
