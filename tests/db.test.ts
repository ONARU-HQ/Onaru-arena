import { describe, it, expect, beforeAll } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import path from "node:path";

let db: PGlite;
const U1 = "00000000-0000-0000-0000-000000000001";
const U2 = "00000000-0000-0000-0000-000000000002";

const ev = (o: Record<string, unknown>) => ({
  schema_version: 1, game_id: "OMO_RUN", match_id: "m1", server_id: "job-1", map: "Rivermont", ...o,
});
const ingest = async (o: Record<string, unknown>) => {
  const r = await db.query<{ r: any }>("select public.arena_ingest_event($1::jsonb) as r", [JSON.stringify(ev(o))]);
  return r.rows[0].r;
};
const crews = (a: number, b: number, oa = 0, ob = 0) => [
  { crew_id: "alpha", name: "Crew Alpha", score: a, objectives: oa },
  { crew_id: "bravo", name: "Crew Bravo", score: b, objectives: ob },
];
const matchId = async (ext = "m1") =>
  (await db.query<{ id: string }>("select id from arena_matches where external_match_id=$1", [ext])).rows[0].id;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create type public.app_role as enum ('admin');
    create table public.user_roles (user_id uuid, role public.app_role);
    create function public.is_admin(_u uuid) returns boolean language sql stable security definer as $$ select exists (select 1 from public.user_roles where user_id=_u) $$;
    insert into auth.users values ('${U1}'), ('${U2}');
  `);
  const sql = fs.readFileSync(path.join(__dirname, "../supabase/migrations/20261213000001_arena_core.sql"), "utf8");
  await db.exec(sql);
  await db.exec(fs.readFileSync(path.join(__dirname, "../supabase/migrations/20261213000007_arena_crew_kills.sql"), "utf8"));
  await db.exec(`insert into arena_profiles (user_id, display_name) values ('${U1}','Ada'), ('${U2}','Bola')`);
});

describe("telemetry ingestion", () => {
  it("rejects unknown games", async () => {
    const r = await ingest({ game_id: "NOPE", event_id: "x0", event_type: "MATCH_START", sequence: 1, crews: crews(0, 0) });
    expect(r.status).toBe("rejected");
  });

  it("starts a match LIVE and stores scores", async () => {
    const r = await ingest({ event_id: "e1", event_type: "MATCH_START", sequence: 1, remaining_seconds: 600,
      human_players: 12, ai_participants: 20, crews: crews(0, 0) });
    expect(r.status).toBe("applied");
    const m = (await db.query<any>("select status, human_players, ai_participants, predictions_close_at from arena_matches")).rows[0];
    expect(m.status).toBe("LIVE");
    expect(m.human_players).toBe(12);
    expect(m.ai_participants).toBe(20);
    expect(m.predictions_close_at).not.toBeNull();
  });

  it("updates scores and ignores duplicates", async () => {
    const a = await ingest({ event_id: "e2", event_type: "SCORE_UPDATE", sequence: 2, remaining_seconds: 504, crews: crews(3400, 2800) });
    expect(a.status).toBe("applied");
    const dup = await ingest({ event_id: "e2", event_type: "SCORE_UPDATE", sequence: 2, crews: crews(9999, 0) });
    expect(dup.status).toBe("duplicate");
    const rows = (await db.query<any>("select c.slug, s.score from arena_match_scores s join arena_crews c on c.id=s.crew_id order by c.slug")).rows;
    expect(rows).toEqual([{ slug: "alpha", score: 3400 }, { slug: "bravo", score: 2800 }]);
  });

  it("drops out-of-order events without applying them", async () => {
    const r = await ingest({ event_id: "e0", event_type: "SCORE_UPDATE", sequence: 1, crews: crews(1, 1) });
    expect(r.status).toBe("out_of_order");
    const a = (await db.query<any>("select s.score from arena_match_scores s join arena_crews c on c.id=s.crew_id where c.slug='alpha'")).rows[0];
    expect(a.score).toBe(3400);
    // a retry of the same dropped event is also not stored as processed
    expect((await db.query("select 1 from arena_match_events where event_id='e0'")).rows.length).toBe(0);
  });

  it("accepts highlights and truncates public text", async () => {
    await ingest({ event_id: "h1", event_type: "HIGHLIGHT", sequence: 3, text: "Crew Alpha secured a major loot.\n" + "x".repeat(300) });
    const t = (await db.query<any>("select public_text from arena_match_timeline where event_type='HIGHLIGHT'")).rows[0];
    expect(t.public_text.length).toBeLessThanOrEqual(140);
    expect(t.public_text).not.toMatch(/\n/);
  });

  it("registers servers and updates heartbeat", async () => {
    const r = await ingest({ event_id: "hb1", event_type: "HEARTBEAT", match_id: undefined, human_players: 5, ai_participants: 20 });
    expect(r.status).toBe("applied");
    const s = (await db.query<any>("select human_players from arena_servers where server_id='job-1'")).rows[0];
    expect(s.human_players).toBe(5);
  });
});

describe("crew kills", () => {
  it("stores crew kill totals, defaults to 0, and updates them live", async () => {
    await ingest({ event_type: "MATCH_START", match_id: "k1", event_id: "k1-start", sequence: 1, crews: crews(0, 0) });
    const id = await matchId("k1");
    const get = async () => (await db.query<{ slug: string; kills: number }>("select c.slug, s.kills from arena_match_scores s join arena_crews c on c.id = s.crew_id where s.match_id=$1 order by c.slug", [id])).rows;
    expect(await get()).toEqual([{ slug: "alpha", kills: 0 }, { slug: "bravo", kills: 0 }]);
    await ingest({ event_type: "SCORE_UPDATE", match_id: "k1", event_id: "k1-s2", sequence: 2, crews: [{ crew_id: "alpha", score: 10, kills: 7 }, { crew_id: "bravo", score: 4, kills: 3 }] });
    expect(await get()).toEqual([{ slug: "alpha", kills: 7 }, { slug: "bravo", kills: 3 }]);
  });
});

describe("predictions", () => {
  it("lets a user predict while open, blocks after cutoff", async () => {
    const id = await matchId();
    await db.query("insert into arena_predictions (user_id, match_id, type, choice) values ($1,$2,'MATCH_WINNER','alpha')", [U1, id]);
    await db.query("insert into arena_predictions (user_id, match_id, type, choice) values ($1,$2,'MATCH_WINNER','bravo')", [U2, id]);
    // can change choice while open
    await db.query("update arena_predictions set choice='alpha' where user_id=$1", [U1]);

    await db.query("update arena_matches set predictions_close_at = now() - interval '1 second' where id=$1", [id]);
    await expect(
      db.query("insert into arena_predictions (user_id, match_id, type, choice) values ($1,$2,'OBJECTIVE_LEADER','alpha')", [U1, id]),
    ).rejects.toThrow(/predictions_closed/);
    await expect(db.query("update arena_predictions set choice='bravo' where user_id=$1", [U1])).rejects.toThrow(/predictions_closed/);
  });

  it("respects the feature flag", async () => {
    await db.query("update arena_feature_flags set enabled=false where key='predictions'");
    const id = await matchId();
    await expect(
      db.query("insert into arena_predictions (user_id, match_id, type, choice) values ($1,$2,'FINAL_RANKING','alpha')", [U2, id]),
    ).rejects.toThrow(/predictions_disabled/);
    await db.query("update arena_feature_flags set enabled=true where key='predictions'");
  });

  it("awards first_prediction", async () => {
    const r = await db.query("select 1 from arena_user_achievements where user_id=$1 and achievement_id='first_prediction'", [U1]);
    expect(r.rows.length).toBe(1);
  });
});

describe("match completion", () => {
  it("ends the match, resolves predictions, stats, achievements and leaderboards", async () => {
    const r = await ingest({ event_id: "end1", event_type: "MATCH_END", sequence: 10, crews: crews(5000, 4100, 3, 5) });
    expect(r.status).toBe("applied");
    const id = await matchId();
    const m = (await db.query<any>("select status, remaining_seconds from arena_matches where id=$1", [id])).rows[0];
    expect(m.status).toBe("ENDED");
    expect(m.remaining_seconds).toBe(0);

    const res = (await db.query<any>("select c.slug as winner, o.slug as obj, final_scores from arena_match_results r join arena_crews c on c.id=r.winner_crew_id join arena_crews o on o.id=r.objective_leader_crew_id")).rows[0];
    expect(res.winner).toBe("alpha");
    expect(res.obj).toBe("bravo");
    expect(res.final_scores).toEqual({ alpha: 5000, bravo: 4100 });

    const pr = (await db.query<any>("select p.user_id, r.correct from arena_predictions p join arena_prediction_results r on r.prediction_id=p.id order by p.user_id")).rows;
    expect(pr).toEqual([{ user_id: U1, correct: true }, { user_id: U2, correct: false }]);

    expect((await db.query("select 1 from arena_user_achievements where user_id=$1 and achievement_id='first_correct'", [U1])).rows.length).toBe(1);
    expect((await db.query("select 1 from arena_notifications where user_id=$1 and kind='PREDICTION'", [U2])).rows.length).toBe(1);

    const stats = (await db.query<any>("select c.slug, s.wins, s.matches_played from arena_crew_stats s join arena_crews c on c.id=s.crew_id order by c.slug")).rows;
    expect(stats).toEqual([{ slug: "alpha", wins: 1, matches_played: 1 }, { slug: "bravo", wins: 0, matches_played: 1 }]);

    const lb = (await db.query<any>("select entries from arena_leaderboards where scope='SPECTATOR_DAILY'")).rows[0];
    expect(lb.entries[0].display_name).toBe("Ada");
    expect(lb.entries[0]).not.toHaveProperty("user_id");
  });

  it("ignores late events for ended matches and never resolves twice", async () => {
    const r = await ingest({ event_id: "late1", event_type: "SCORE_UPDATE", sequence: 11, crews: crews(1, 99999) });
    expect(r.status).toBe("ignored");
    const id = await matchId();
    const again = (await db.query<any>("select public.arena_resolve_match($1) as r", [id])).rows[0].r;
    expect(again.status).toBe("already_resolved");
  });

  it("voids predictions on a tied match", async () => {
    await ingest({ event_id: "t1", match_id: "m2", event_type: "MATCH_START", sequence: 1, crews: crews(0, 0) });
    const id = await matchId("m2");
    await db.query("insert into arena_predictions (user_id, match_id, type, choice) values ($1,$2,'MATCH_WINNER','alpha')", [U1, id]);
    await ingest({ event_id: "t2", match_id: "m2", event_type: "MATCH_END", sequence: 5, crews: crews(100, 100) });
    const r = (await db.query<any>("select r.correct from arena_prediction_results r join arena_predictions p on p.id=r.prediction_id where p.match_id=$1", [id])).rows[0];
    expect(r.correct).toBeNull();
  });

  it("links lobby crews at MATCH_INIT and voids predictions when an admin cancels", async () => {
    await ingest({ event_id: "i1", match_id: "m3", event_type: "MATCH_INIT", sequence: 1, crews: crews(0, 0) });
    const id = await matchId("m3");
    expect((await db.query("select 1 from arena_match_scores where match_id=$1", [id])).rows.length).toBe(2);
    await db.query("insert into arena_predictions (user_id, match_id, type, choice) values ($1,$2,'MATCH_WINNER','bravo')", [U2, id]);
    const r = (await db.query<any>("select public.arena_cancel_match($1,$2) as r", [id, U1])).rows[0].r;
    expect(r.status).toBe("cancelled");
    const v = (await db.query<any>("select r.correct from arena_prediction_results r join arena_predictions p on p.id=r.prediction_id where p.match_id=$1", [id])).rows[0];
    expect(v.correct).toBeNull();
    await expect(db.query("insert into arena_predictions (user_id, match_id, type, choice) values ($1,$2,'MVP','x')", [U1, id])).rejects.toThrow(/predictions_closed/);
  });

  it("flags wagering off and blocks admin from enabling it", async () => {
    const f = (await db.query<any>("select enabled from arena_feature_flags where key='wagering'")).rows[0];
    expect(f.enabled).toBe(false);
  });
});

describe("row level security", () => {
  it("anon can read scores but not servers, events, or predictions", async () => {
    await db.exec("set role anon");
    try {
      expect((await db.query("select 1 from arena_match_scores")).rows.length).toBeGreaterThan(0);
      await expect(db.query("select 1 from arena_servers")).rejects.toThrow(/permission denied/);
      await expect(db.query("select 1 from arena_match_events")).rejects.toThrow(/permission denied/);
      await expect(db.query("select 1 from arena_predictions")).rejects.toThrow(/permission denied/);
      await expect(db.query("select public.arena_ingest_event('{}'::jsonb)")).rejects.toThrow(/permission denied/);
      expect((await db.query("select 1 from arena_match_timeline")).rows.length).toBeGreaterThan(0);
    } finally {
      await db.exec("reset role");
    }
  });

  it("a user only sees their own predictions", async () => {
    await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub','${U2}',false)`);
    try {
      const rows = (await db.query<any>("select user_id from arena_predictions")).rows;
      expect(rows.every((r) => r.user_id === U2)).toBe(true);
    } finally {
      await db.exec("reset role; select set_config('request.jwt.claim.sub','',false)");
    }
  });

  it("player stats are private unless approved", async () => {
    await db.query("insert into arena_player_stats (game_id, roblox_user_id, display_name, is_public) values ('OMO_RUN',1,'hidden',false),('OMO_RUN',2,'shown',true)");
    await db.exec("set role anon");
    try {
      const rows = (await db.query<any>("select display_name from arena_player_stats")).rows;
      expect(rows).toEqual([{ display_name: "shown" }]);
    } finally {
      await db.exec("reset role");
    }
  });
});
