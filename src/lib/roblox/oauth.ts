import { createHash, randomBytes } from "node:crypto";

/** Roblox OAuth 2.0 (authorization code + PKCE). Official "Sign in with Roblox"; no bio or password involved. */
export const ROBLOX_AUTHORIZE_URL = "https://apis.roblox.com/oauth/v1/authorize";
export const ROBLOX_TOKEN_URL = "https://apis.roblox.com/oauth/v1/token";
export const ROBLOX_USERINFO_URL = "https://apis.roblox.com/oauth/v1/userinfo";
export const OAUTH_COOKIE = "arena_rblx_oauth";
export const OAUTH_TTL_S = 10 * 60;

export const oauthConfigured = () => !!process.env.ROBLOX_OAUTH_CLIENT_ID && !!process.env.ROBLOX_OAUTH_CLIENT_SECRET;

const b64url = (b: Buffer) => b.toString("base64url");

export function newState(): { state: string; verifier: string } {
  return { state: b64url(randomBytes(24)), verifier: b64url(randomBytes(48)) };
}
export const challengeFor = (verifier: string) => b64url(createHash("sha256").update(verifier).digest());

export function authorizeUrl(redirectUri: string, state: string, verifier: string): string {
  const u = new URL(ROBLOX_AUTHORIZE_URL);
  u.searchParams.set("client_id", process.env.ROBLOX_OAUTH_CLIENT_ID!);
  u.searchParams.set("redirect_uri", redirectUri);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("scope", "openid profile");
  u.searchParams.set("state", state);
  u.searchParams.set("code_challenge", challengeFor(verifier));
  u.searchParams.set("code_challenge_method", "S256");
  return u.toString();
}

/** Cookie value `state.verifier.userId` — binds the round trip to the signed-in Arena user. */
export const packCookie = (state: string, verifier: string, userId: string) => `${state}.${verifier}.${userId}`;
export function unpackCookie(v: string | undefined): { state: string; verifier: string; userId: string } | null {
  if (!v) return null;
  const [state, verifier, userId, ...rest] = v.split(".");
  return state && verifier && userId && rest.length === 0 ? { state, verifier, userId } : null;
}

export type RobloxIdentity = { id: number; username: string; displayName: string };

/** Exchange the code, then read the verified identity. Returns null on any failure (never throws, never logs secrets). */
export async function exchangeForIdentity(code: string, verifier: string, redirectUri: string): Promise<RobloxIdentity | null> {
  try {
    const tok = await fetch(ROBLOX_TOKEN_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code", code, redirect_uri: redirectUri, code_verifier: verifier,
        client_id: process.env.ROBLOX_OAUTH_CLIENT_ID!, client_secret: process.env.ROBLOX_OAUTH_CLIENT_SECRET!,
      }),
      cache: "no-store",
    });
    if (!tok.ok) return null;
    const access = (await tok.json())?.access_token;
    if (typeof access !== "string") return null;
    const info = await fetch(ROBLOX_USERINFO_URL, { headers: { authorization: `Bearer ${access}` }, cache: "no-store" });
    if (!info.ok) return null;
    const j = await info.json();
    const id = Number(j?.sub);
    if (!Number.isSafeInteger(id) || id <= 0) return null;
    const username = String(j?.preferred_username ?? j?.name ?? "");
    return { id, username, displayName: String(j?.nickname ?? j?.name ?? username) };
  } catch {
    return null;
  }
}
