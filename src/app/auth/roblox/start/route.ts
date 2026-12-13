import { NextResponse } from "next/server";
import { getUser } from "@/lib/data";
import { linkingAvailable } from "@/lib/roblox/link";
import { authorizeUrl, newState, OAUTH_COOKIE, OAUTH_TTL_S, oauthConfigured, packCookie } from "@/lib/roblox/oauth";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const origin = new URL(request.url).origin;
  const user = await getUser();
  if (!user) return NextResponse.redirect(`${origin}/login?next=/profile/roblox`);
  if (!linkingAvailable() || !oauthConfigured()) return NextResponse.redirect(`${origin}/profile/roblox?e=unavailable`);
  if (!rateLimit(`rblx-oauth:${user.id}`, 10, 10 * 60_000)) return NextResponse.redirect(`${origin}/profile/roblox?e=rate`);
  const { state, verifier } = newState();
  const res = NextResponse.redirect(authorizeUrl(`${origin}/auth/roblox/callback`, state, verifier));
  res.cookies.set(OAUTH_COOKIE, packCookie(state, verifier, user.id), { httpOnly: true, secure: true, sameSite: "lax", path: "/auth/roblox", maxAge: OAUTH_TTL_S });
  return res;
}
