import { getDashboard } from "@/lib/data"; import { ok, fail } from "@/lib/api";
export const dynamic = "force-dynamic";
export async function GET() { const d = await getDashboard(); return d ? ok(d) : fail("unauthorized", 401); }
