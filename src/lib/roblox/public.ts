/**
 * Roblox PUBLIC web APIs (no key, no secret). Everything here is read-only public data:
 *   - place → universe, and a game's live "playing" count, visits and capacity
 *   - username → user id, user profile (description), avatar headshot
 * Every function returns null on any failure so a Roblox outage can never break an Arena page.
 */
const TIMEOUT_MS = 4000;

type Opts = { revalidate?: number | false; method?: "GET" | "POST"; body?: unknown };

async function robloxJson(url: string, { revalidate = 30, method = "GET", body }: Opts = {}, fetcher: typeof fetch = fetch): Promise<any | null> {
  try {
    const res = await fetcher(url, {
      method,
      headers: body ? { "content-type": "application/json", accept: "application/json" } : { accept: "application/json" },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
      ...(revalidate === false ? { cache: "no-store" as const } : { next: { revalidate } }),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

const isId = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n > 0;
const count = (n: unknown) => (typeof n === "number" && Number.isFinite(n) && n >= 0 ? Math.floor(n) : null);

/** Roblox usernames: 3–20 chars, letters/digits/underscore, at most one underscore, not at either end. */
export function isValidRobloxUsername(name: string): boolean {
  if (!/^[A-Za-z0-9_]{3,20}$/.test(name)) return false;
  if (name.startsWith("_") || name.endsWith("_")) return false;
  return (name.match(/_/g)?.length ?? 0) <= 1;
}

export async function universeFromPlace(placeId: number | string, fetcher?: typeof fetch): Promise<number | null> {
  const j = await robloxJson(`https://apis.roblox.com/universes/v1/places/${encodeURIComponent(String(placeId))}/universe`, { revalidate: 86400 }, fetcher);
  return isId(j?.universeId) ? j.universeId : null;
}

export type RobloxGameLive = { universeId: number; name: string; playing: number; visits: number | null; maxPlayers: number | null };

export async function getGameLive(universeId: number | string, fetcher?: typeof fetch): Promise<RobloxGameLive | null> {
  const j = await robloxJson(`https://games.roblox.com/v1/games?universeIds=${encodeURIComponent(String(universeId))}`, { revalidate: 30 }, fetcher);
  const g = Array.isArray(j?.data) ? j.data[0] : null;
  const playing = count(g?.playing);
  if (!g || playing == null || typeof g.name !== "string" || !isId(g.id)) return null;
  return { universeId: g.id, name: g.name, playing, visits: count(g.visits), maxPlayers: count(g.maxPlayers) };
}

export type RobloxServer = { id: string; playing: number; maxPlayers: number | null; ping: number | null };

/** Public servers currently running for a place (real Roblox data; each is a live session, not a scored match). */
export async function getPublicServers(placeId: number | string, fetcher?: typeof fetch): Promise<RobloxServer[] | null> {
  const j = await robloxJson(`https://games.roblox.com/v1/games/${encodeURIComponent(String(placeId))}/servers/Public?limit=10&sortOrder=Desc`, { revalidate: 15 }, fetcher);
  if (!Array.isArray(j?.data)) return null;
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  return j.data
    .filter((x: any) => typeof x?.id === "string" && uuid.test(x.id) && count(x.playing) != null)
    .map((x: any) => ({ id: x.id, playing: count(x.playing) as number, maxPlayers: count(x.maxPlayers), ping: count(x.ping) }));
}

export type RobloxUser = { id: number; name: string; displayName: string };

export async function findUserByUsername(username: string, fetcher?: typeof fetch): Promise<RobloxUser | null> {
  if (!isValidRobloxUsername(username)) return null;
  const j = await robloxJson("https://users.roblox.com/v1/usernames/users", { revalidate: false, method: "POST", body: { usernames: [username], excludeBannedUsers: true } }, fetcher);
  const u = Array.isArray(j?.data) ? j.data[0] : null;
  if (!u || !isId(u.id) || typeof u.name !== "string") return null;
  return { id: u.id, name: u.name, displayName: typeof u.displayName === "string" ? u.displayName : u.name };
}

export type RobloxProfile = RobloxUser & { description: string; isBanned: boolean };

/** Never cached: verification must read the profile as it is right now. */
export async function getUserProfile(userId: number | string, fetcher?: typeof fetch): Promise<RobloxProfile | null> {
  const j = await robloxJson(`https://users.roblox.com/v1/users/${encodeURIComponent(String(userId))}`, { revalidate: false }, fetcher);
  if (!j || !isId(j.id) || typeof j.name !== "string") return null;
  return { id: j.id, name: j.name, displayName: typeof j.displayName === "string" ? j.displayName : j.name, description: typeof j.description === "string" ? j.description : "", isBanned: j.isBanned === true };
}

/** Headshot URL for a user id (rbxcdn only). Cached an hour so a header render never waits on Roblox. */
export async function getAvatarHeadshot(userId: number | string, fetcher?: typeof fetch): Promise<string | null> {
  const j = await robloxJson(`https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${encodeURIComponent(String(userId))}&size=150x150&format=Png&isCircular=false`, { revalidate: 3600 }, fetcher);
  const t = Array.isArray(j?.data) ? j.data[0] : null;
  if (!t || t.state !== "Completed" || typeof t.imageUrl !== "string") return null;
  try {
    const u = new URL(t.imageUrl);
    return u.protocol === "https:" && u.hostname.endsWith(".rbxcdn.com") ? u.toString() : null;
  } catch {
    return null;
  }
}
