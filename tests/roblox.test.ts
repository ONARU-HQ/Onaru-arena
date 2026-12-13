import { describe, it, expect, beforeAll } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import path from "node:path";
import { codeExpired, descriptionHasCode, LINK_CODE_TTL_MS, newLinkCode } from "../src/lib/roblox/link-core";
import { findUserByUsername, getAvatarHeadshot, getGameLive, getUserProfile, isValidRobloxUsername, universeFromPlace } from "../src/lib/roblox/public";

const json = (body: unknown, ok = true) => (async () => ({ ok, json: async () => body })) as unknown as typeof fetch;
const boom = (async () => { throw new Error("network"); }) as unknown as typeof fetch;

describe("link codes", () => {
  it("are unambiguous, prefixed and unique", () => {
    const a = newLinkCode(), b = newLinkCode();
    expect(a).toMatch(/^ONARU-[A-HJKMNP-Z2-9]{8}$/);
    expect(a).not.toBe(b);
  });
  it("match a profile description ignoring case, spacing and zero-width characters", () => {
    expect(descriptionHasCode("hi there onaru-ab cd2345 ok", "ONARU-ABCD2345")).toBe(true);
    expect(descriptionHasCode("ONARU​-ABCD2345", "ONARU-ABCD2345")).toBe(true);
    expect(descriptionHasCode("ONARU-ABCD2346", "ONARU-ABCD2345")).toBe(false);
    expect(descriptionHasCode("anything", "")).toBe(false);
  });
  it("expire after 30 minutes", () => {
    const now = Date.now();
    expect(codeExpired(new Date(now - 60_000).toISOString(), now)).toBe(false);
    expect(codeExpired(new Date(now - LINK_CODE_TTL_MS - 1).toISOString(), now)).toBe(true);
    expect(codeExpired(null)).toBe(true);
  });
});

describe("Roblox public API helpers", () => {
  it("validates usernames", () => {
    for (const ok of ["TheSavrynCity", "abc", "a_b", "User123"]) expect(isValidRobloxUsername(ok)).toBe(true);
    for (const bad of ["ab", "_ab", "ab_", "a_b_c", "has space", "x".repeat(21), "bad!", ""]) expect(isValidRobloxUsername(bad)).toBe(false);
  });
  it("reads universe and live stats, and rejects malformed payloads", async () => {
    expect(await universeFromPlace(1, json({ universeId: 10781371865 }))).toBe(10781371865);
    expect(await universeFromPlace(1, json({ universeId: "x" }))).toBeNull();
    expect(await getGameLive(1, json({ data: [{ id: 5, name: "OMO RUN", playing: 12, visits: 63, maxPlayers: 50 }] }))).toEqual({ universeId: 5, name: "OMO RUN", playing: 12, visits: 63, maxPlayers: 50 });
    expect(await getGameLive(1, json({ data: [{ id: 5, name: "x", playing: -1 }] }))).toBeNull();
    expect(await getGameLive(1, json({ data: [] }))).toBeNull();
  });
  it("never throws when Roblox is down or errors", async () => {
    expect(await getGameLive(1, boom)).toBeNull();
    expect(await getUserProfile(1, json({}, false))).toBeNull();
    expect(await findUserByUsername("TheSavrynCity", boom)).toBeNull();
  });
  it("finds users and only accepts https rbxcdn avatars", async () => {
    expect(await findUserByUsername("not a name!", json({ data: [{ id: 1, name: "x" }] }))).toBeNull();
    expect(await findUserByUsername("TheSavrynCity", json({ data: [{ id: 9, name: "TheSavrynCity", displayName: "Yomi" }] }))).toEqual({ id: 9, name: "TheSavrynCity", displayName: "Yomi" });
    expect(await getAvatarHeadshot(9, json({ data: [{ state: "Completed", imageUrl: "https://tr.rbxcdn.com/abc/150/150/AvatarHeadshot/Png" }] }))).toContain("rbxcdn.com");
    expect(await getAvatarHeadshot(9, json({ data: [{ state: "Completed", imageUrl: "https://evil.example.com/a.png" }] }))).toBeNull();
    expect(await getAvatarHeadshot(9, json({ data: [{ state: "Pending", imageUrl: "https://tr.rbxcdn.com/a" }] }))).toBeNull();
  });
});

describe("arena_roblox_links migration", () => {
  let db: PGlite;
  const U1 = "00000000-0000-0000-0000-000000000001", U2 = "00000000-0000-0000-0000-000000000002";
  beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
      create role anon; create role authenticated; create role service_role bypassrls;
      create schema auth; create table auth.users (id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      insert into auth.users values ('${U1}'), ('${U2}');
    `);
    await db.exec(fs.readFileSync(path.join(__dirname, "../supabase/migrations/20261213000006_arena_roblox_links.sql"), "utf8"));
    await db.exec(`insert into public.arena_roblox_links (user_id, roblox_user_id, roblox_username, linked_at, pending_code) values ('${U1}', 111, 'one', now(), 'SECRET-CODE')`);
    await db.exec(`insert into public.arena_roblox_links (user_id, roblox_user_id, roblox_username, linked_at) values ('${U2}', 222, 'two', now())`);
  });
  const as = async (role: string, uid: string | null, sql: string) => {
    await db.exec(`set role ${role}; select set_config('request.jwt.claim.sub', '${uid ?? ""}', false);`);
    try { return await db.query<any>(sql); } finally { await db.exec("reset role"); }
  };
  it("lets a user read only their own linked identity", async () => {
    const r = await as("authenticated", U1, "select user_id, roblox_username from public.arena_roblox_links");
    expect(r.rows).toEqual([{ user_id: U1, roblox_username: "one" }]);
  });
  it("hides the pending code from signed-in users", async () => {
    await expect(as("authenticated", U1, "select pending_code from public.arena_roblox_links")).rejects.toThrow();
  });
  it("blocks users from writing a link themselves (no self-claiming)", async () => {
    await expect(as("authenticated", U1, "update public.arena_roblox_links set roblox_user_id = 999")).rejects.toThrow();
    await expect(as("authenticated", U1, "insert into public.arena_roblox_links (user_id, roblox_user_id) values ('" + U1 + "', 5)")).rejects.toThrow();
    await expect(as("authenticated", U1, "delete from public.arena_roblox_links")).rejects.toThrow();
    await expect(as("anon", null, "select 1 from public.arena_roblox_links")).rejects.toThrow();
  });
  it("enforces one Roblox account per Arena account", async () => {
    await expect(as("service_role", null, `update public.arena_roblox_links set roblox_user_id = 111 where user_id = '${U2}'`)).rejects.toThrow(/unique|duplicate/i);
  });
});

import { challengeFor, newState, packCookie, unpackCookie, authorizeUrl } from "../src/lib/roblox/oauth";
import { createHash } from "node:crypto";

describe("roblox oauth helpers", () => {
  it("builds a PKCE S256 challenge from the verifier", () => {
    const { verifier } = newState();
    expect(challengeFor(verifier)).toBe(createHash("sha256").update(verifier).digest("base64url"));
  });
  it("round-trips the state cookie and rejects malformed ones", () => {
    const { state, verifier } = newState();
    expect(unpackCookie(packCookie(state, verifier, "u1"))).toEqual({ state, verifier, userId: "u1" });
    expect(unpackCookie(undefined)).toBeNull();
    expect(unpackCookie("a.b")).toBeNull();
    expect(unpackCookie("a.b.c.d")).toBeNull();
  });
  it("authorize URL carries state, PKCE and the exact redirect", () => {
    process.env.ROBLOX_OAUTH_CLIENT_ID = "cid";
    const u = new URL(authorizeUrl("https://x.test/auth/roblox/callback", "S", "V"));
    expect(u.searchParams.get("state")).toBe("S");
    expect(u.searchParams.get("code_challenge_method")).toBe("S256");
    expect(u.searchParams.get("redirect_uri")).toBe("https://x.test/auth/roblox/callback");
    expect(u.searchParams.get("scope")).toBe("openid profile");
  });
});
