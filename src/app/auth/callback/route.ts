import { NextResponse } from "next/server";
import { createSupabaseServer } from "@/lib/supabase/server";
import { ensureArenaProfile } from "@/lib/profile";
import { safeNext } from "@/lib/safe-redirect";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = safeNext(url.searchParams.get("next"));
  const origin = process.env.NEXT_PUBLIC_APP_URL && process.env.VERCEL_ENV === "production" ? process.env.NEXT_PUBLIC_APP_URL : url.origin;
  if (!code) return NextResponse.redirect(`${origin}/login?error=auth`);
  const sb = await createSupabaseServer();
  const { data, error } = await sb.auth.exchangeCodeForSession(code);
  if (error || !data.user) return NextResponse.redirect(`${origin}/login?error=auth`);
  await ensureArenaProfile(sb, data.user);        // shared ONARU identity → Arena profile (no duplicate account)
  return NextResponse.redirect(`${origin}${next}`);
}
