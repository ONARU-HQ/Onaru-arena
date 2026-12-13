import { handleTelemetry } from "@/lib/telemetry/handler";
export const dynamic = "force-dynamic";
export const POST = (req: Request) => handleTelemetry(req, ["MATCH_SNAPSHOT"]);
