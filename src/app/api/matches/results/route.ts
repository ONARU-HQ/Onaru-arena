import { getResults } from "@/lib/data"; import { ok } from "@/lib/api";
export const dynamic = "force-dynamic";
export const GET = async () => ok({ matches: await getResults() }, { cache: true });
