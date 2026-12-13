import { describe, it, expect, beforeAll } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import path from "node:path";
import { signWebhook, verifyWebhook } from "../src/lib/trysa/payments";

let db: PGlite;
const U1 = "00000000-0000-0000-0000-000000000001";
const U2 = "00000000-0000-0000-0000-000000000002";
const q = async (sql: string, p: unknown[] = []) => (await db.query<any>(sql, p)).rows;
const create = async (u: string, ngn: number, verified = true) => (await q("select public.arena_create_token_order($1,$2,$3) r", [u, ngn * 100, verified]))[0].r;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth; create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create type public.app_role as enum ('admin'); create table public.user_roles (user_id uuid, role public.app_role);
    create function public.is_admin(_u uuid) returns boolean language sql stable security definer as $$ select exists (select 1 from public.user_roles where user_id=_u) $$;
    insert into auth.users values ('${U1}'), ('${U2}');
  `);
  for (const f of ["20261213000001_arena_core.sql", "20261213000002_arena_tokens.sql", "20261213000003_arena_prediction_splits.sql", "20261213000004_arena_hardening.sql", "20261213000005_arena_function_grants.sql"])
    await db.exec(fs.readFileSync(path.join(__dirname, "../supabase/migrations", f), "utf8"));
});

describe("token purchases", () => {
  it("is closed by default, and closed until a rate is set", async () => {
    expect((await create(U1, 1000)).error).toBe("purchases_closed");
    await db.exec("update arena_feature_flags set enabled = true where key='token_purchases'");
    expect((await create(U1, 1000)).error).toBe("rate_not_set");
    await db.exec("update arena_token_settings set tokens_per_ngn = 2.5 where id = 1");
  });

  it("requires an 18+ attestation, then identity verification", async () => {
    expect((await create(U1, 1000)).error).toBe("age_attestation_required");
    await db.exec(`insert into arena_age_attestations (user_id) values ('${U1}')`);
    expect((await create(U1, 1000)).error).toBe("identity_verification_required");
    await db.exec(`select arena_mark_verified('${U1}', 'kyc-1')`);
    const r = await create(U1, 1000);
    expect(Number(r.tokens)).toBe(2500);
  });

  it("enforces min, max and whole-naira amounts", async () => {
    expect((await create(U1, 500)).error).toBe("amount_out_of_range");
    expect((await create(U1, 60000)).error).toBe("amount_out_of_range");
    expect((await q("select arena_create_token_order($1,150050,true) r", [U1]))[0].r.error).toBe("amount_out_of_range");
  });

  it("enforces the daily limit across pending and paid orders", async () => {
    await db.exec("update arena_token_settings set daily_limit_ngn = 3000 where id = 1");
    expect((await create(U1, 1000)).order_id).toBeTruthy();        // 1000 (earlier pending) + this = 2000
    expect((await create(U1, 2000)).error).toBe("daily_limit_reached");
    await db.exec("update arena_token_settings set daily_limit_ngn = 100000 where id = 1");
  });

  it("credits exactly once, even if the webhook is delivered twice", async () => {
    const o = await create(U1, 2000);
    const a = (await q("select arena_credit_order($1,'ps_1',200000,'NGN') r", [o.order_id]))[0].r;
    const b = (await q("select arena_credit_order($1,'ps_1',200000,'NGN') r", [o.order_id]))[0].r;
    expect(a.status).toBe("credited"); expect(b.status).toBe("already_paid");
    expect(Number((await q("select balance from arena_token_wallets where user_id=$1", [U1]))[0].balance)).toBe(5000);
    expect((await q("select count(*)::int n from arena_token_ledger where order_id=$1", [o.order_id]))[0].n).toBe(1);
    expect((await q("select count(*)::int n from arena_notifications where user_id=$1 and kind='TOKENS'", [U1]))[0].n).toBe(1);
  });

  it("refuses to credit when the paid amount or currency differs", async () => {
    const o = await create(U1, 1000);
    expect((await q("select arena_credit_order($1,'ps_2',50000,'NGN') r", [o.order_id]))[0].r.status).toBe("amount_mismatch");
    const o2 = await create(U1, 1000);
    expect((await q("select arena_credit_order($1,'ps_3',100000,'USD') r", [o2.order_id]))[0].r.status).toBe("amount_mismatch");
    expect((await q("select status from arena_token_orders where id=$1", [o.order_id]))[0].status).toBe("MISMATCH");
    expect(Number((await q("select balance from arena_token_wallets where user_id=$1", [U1]))[0].balance)).toBe(5000);
  });

  it("rejects a webhook whose reference differs from the one TRYSA attached", async () => {
    const o = await create(U1, 1000);
    await db.exec(`select arena_attach_checkout('${o.order_id}', 'ps_real', 'https://x')`);
    expect((await q("select arena_credit_order($1,'ps_other',100000,'NGN') r", [o.order_id]))[0].r.status).toBe("reference_mismatch");
  });

  it("locks the rate at order time", async () => {
    const o = await create(U1, 1000);
    await db.exec("update arena_token_settings set tokens_per_ngn = 100 where id = 1");
    await q("select arena_credit_order($1,'ps_lock',100000,'NGN')", [o.order_id]);
    expect(Number((await q("select tokens from arena_token_orders where id=$1", [o.order_id]))[0].tokens)).toBe(2500);
    await db.exec("update arena_token_settings set tokens_per_ngn = 2.5 where id = 1");
  });
});

describe("token safety", () => {
  it("spends on perks, never below zero", async () => {
    await db.exec("insert into arena_perks (id, name, price_tokens, enabled) values ('00000000-0000-0000-0000-0000000000aa','Crew banner',1000,true), ('00000000-0000-0000-0000-0000000000ab','Hidden',1,false)");
    expect((await q("select arena_spend_tokens($1,'00000000-0000-0000-0000-0000000000aa') r", [U1]))[0].r.status).toBe("spent");
    expect((await q("select arena_spend_tokens($1,'00000000-0000-0000-0000-0000000000ab') r", [U1]))[0].r.error).toBe("perk_unavailable");
    expect((await q("select arena_spend_tokens($1,'00000000-0000-0000-0000-0000000000aa') r", [U2]))[0].r.error).toBe("insufficient_balance");
    await expect(db.exec(`update arena_token_wallets set balance = -1 where user_id='${U1}'`)).rejects.toThrow();
  });

  it("has no ledger kind for payouts, withdrawals or stakes", async () => {
    for (const kind of ["PREDICTION_PAYOUT", "WITHDRAWAL", "STAKE", "TRANSFER"])
      await expect(db.exec(`insert into arena_token_ledger (user_id, kind, amount, balance_after) values ('${U1}','${kind}',1,1)`)).rejects.toThrow();
  });

  it("makes the ledger append-only", async () => {
    await expect(db.exec("update arena_token_ledger set amount = 999")).rejects.toThrow(/append-only/);
    await expect(db.exec("delete from arena_token_ledger")).rejects.toThrow(/append-only/);
  });

  it("lets users read only their own wallet, and never write it", async () => {
    await db.exec("set role authenticated; select set_config('request.jwt.claim.sub', '" + U2 + "', false)");
    expect(await q("select * from arena_token_wallets")).toHaveLength(0);
    expect(await q("select * from arena_token_ledger")).toHaveLength(0);
    await expect(db.exec("update arena_token_wallets set balance = 1e9")).rejects.toThrow();
    await expect(db.exec(`select arena_credit_order('${U1}', 'x', 1, 'NGN')`)).rejects.toThrow();   // functions are service_role only
    await db.exec("reset role");
  });
});

describe("prediction split view", () => {
  it("exposes anonymous counts only", async () => {
    await db.exec(`insert into arena_crews (id, game_id, slug, name) values ('00000000-0000-0000-0000-00000000c001','OMO_RUN','alpha','Alpha');
      insert into arena_matches (id, game_id, external_match_id, status, predictions_close_at) values ('00000000-0000-0000-0000-00000000f001','OMO_RUN','x1','LIVE', now() + interval '1 hour')`);
    await db.exec(`insert into arena_predictions (user_id, match_id, type, choice) values ('${U1}','00000000-0000-0000-0000-00000000f001','MATCH_WINNER','alpha'), ('${U2}','00000000-0000-0000-0000-00000000f001','MATCH_WINNER','alpha')`);
    const cols = (await q("select column_name from information_schema.columns where table_name='arena_prediction_splits'")).map((r: any) => r.column_name);
    expect(cols.sort()).toEqual(["choice", "match_id", "n"]);
    await db.exec("set role anon");
    expect((await q("select n from arena_prediction_splits"))[0].n).toBe(2);
    await db.exec("reset role");
  });
});

describe("TRYSA webhook signature", () => {
  const secret = "s".repeat(32), body = '{"type":"payment.succeeded"}', now = 1_800_000_000_000;
  const hdr = (ts: number, b = body, s = secret) => `t=${ts},v1=${signWebhook(s, String(ts), b)}`;
  it("accepts a valid signature", () => expect(verifyWebhook(hdr(now / 1000), body, secret, now)).toBe(true));
  it("rejects a tampered body, wrong secret, stale timestamp and junk", () => {
    expect(verifyWebhook(hdr(now / 1000), body + " ", secret, now)).toBe(false);
    expect(verifyWebhook(hdr(now / 1000, body, "x".repeat(32)), body, secret, now)).toBe(false);
    expect(verifyWebhook(hdr(now / 1000 - 600), body, secret, now)).toBe(false);
    expect(verifyWebhook("garbage", body, secret, now)).toBe(false);
    expect(verifyWebhook(null, body, secret, now)).toBe(false);
    expect(verifyWebhook(hdr(now / 1000), body, "short", now)).toBe(false);
  });
  it("accepts the old secret during rotation", () => expect(verifyWebhook(hdr(now / 1000), body, `${"n".repeat(32)},${secret}`, now)).toBe(true));
});
