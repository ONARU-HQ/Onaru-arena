import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getUser } from "@/lib/data";
import { saveVerifiedLink } from "@/lib/roblox/link";
import { exchangeForIdentity, OAUTH_COOKIE, unpackCookie } from "@/lib/roblox/oauth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const origin = url.origin;
  const back = (q: string) => {
    const r = NextResponse.redirect(`${origin}/profile/roblox?${q}`);
    r.cookies.set(OAUTH_COOKIE, "", { path: "/auth/roblox", maxAge: 0 });
    return r;
  };
  const jar = await cookies();
  const saved = unpackCookie(jar.get(OAUTH_COOKIE)?.value);
  const user = await getUser();
  if (!user) return NextResponse.redirect(`${origin}/login?next=/profile/roblox`);
  if (url.searchParams.get("error")) return back("e=denied");
  const code = url.searchParams.get("code");
  if (!saved || !code || saved.userId !== user.id || saved.state !== url.searchParams.get("state")) return back("e=state");
  const who = await exchangeForIdentity(code, saved.verifier, `${origin}/auth/roblox/callback`);
  if (!who) return back("e=roblox_unreachable");
  const r = await saveVerifiedLink(user.id, who);
  return back(r.error ? `e=${r.error}` : "ok=1");
}
