import { getGames } from "@/lib/data"; import { ok } from "@/lib/api";
export const dynamic = "force-dynamic";
export const GET = async () => ok({ games: await getGames() }, { cache: true });
