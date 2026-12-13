import { handleTelemetry } from "@/lib/telemetry/handler";
export const dynamic = "force-dynamic";
export const POST = (req: Request) =>
  handleTelemetry(req, ["MATCH_INIT", "MATCH_START", "SCORE_UPDATE", "PLAYER_COUNT", "TIMER_SYNC", "HIGHLIGHT"]);
