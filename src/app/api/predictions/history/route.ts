import { getMyPredictions, getUser } from "@/lib/data"; import { ok, fail } from "@/lib/api";
export const dynamic = "force-dynamic";
export async function GET() { if (!(await getUser())) return fail("unauthorized", 401); return ok({ predictions: await getMyPredictions() }); }
