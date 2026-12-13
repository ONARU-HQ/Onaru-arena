import { NextResponse } from "next/server";
export const ok = (data: unknown, opts: { cache?: boolean } = {}) =>
  NextResponse.json(data, { headers: { "Cache-Control": opts.cache ? "public, s-maxage=2, stale-while-revalidate=10" : "no-store" } });
export const fail = (error: string, status = 400) => NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
