-- ONARU ARENA — core schema (v1.0.0)
-- Shares identity with ONARU OS: auth.users, public.is_admin(uuid), public.user_roles.
-- NEVER reads public.profiles for public output (it holds email addresses).
-- No wagering, staking, deposits or token logic exists here by design.

do $$
begin
  if to_regprocedure('public.is_admin(uuid)') is null then
    raise exception 'ONARU OS public.is_admin(uuid) not found. Run this migration on the shared ONARU OS Supabase project.';
  end if;
end $$;

-- ───────────────────────────── reference tables ─────────────────────────────

create table public.arena_games (
  id text primary key,                         -- e.g. OMO_RUN
  slug text not null unique,
  name text not null,
  tagline text,
  hero_image text,
  roblox_universe_id bigint,
  roblox_place_id bigint,
  enabled boolean not null default true,
  prediction_window_seconds int not null default 180,
  created_at timestamptz not null default now()
);

create table public.arena_servers (
  id uuid primary key default gen_random_uuid(),
  game_id text not null references public.arena_games(id),
  server_id text not null,                     -- Roblox JobId
  place_id bigint,
  status text not null default 'ONLINE' check (status in ('ONLINE','OFFLINE')),
  human_players int not null default 0,
  ai_participants int not null default 0,
  registered_at timestamptz not null default now(),
  last_heartbeat_at timestamptz not null default now(),
  unique (game_id, server_id)
);

create table public.arena_crews (
  id uuid primary key default gen_random_uuid(),
  game_id text not null references public.arena_games(id),
  slug text not null,
  name text not null,
  logo_url text,
  color text,
  created_at timestamptz not null default now(),
  unique (game_id, slug)
);

create table public.arena_tournaments (
  id uuid primary key default gen_random_uuid(),
  game_id text not null references public.arena_games(id),
  name text not null,
  description text,
  status text not null default 'UPCOMING' check (status in ('UPCOMING','LIVE','COMPLETED')),
  winner_crew_id uuid references public.arena_crews(id),
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default now()
);

-- ───────────────────────────── match tables ─────────────────────────────

create table public.arena_matches (
  id uuid primary key default gen_random_uuid(),
  game_id text not null references public.arena_games(id),
  external_match_id text not null,
  server_ref uuid references public.arena_servers(id),
  tournament_id uuid references public.arena_tournaments(id),
  title text,
  map text,
  status text not null default 'SCHEDULED' check (status in ('SCHEDULED','LIVE','ENDED','CANCELLED')),
  scheduled_for timestamptz,
  started_at timestamptz,
  ended_at timestamptz,
  remaining_seconds int,
  human_players int not null default 0,
  ai_participants int not null default 0,
  last_sequence bigint not null default 0,
  last_event_at timestamptz,
  predictions_close_at timestamptz,
  created_at timestamptz not null default now(),
  unique (game_id, external_match_id)
);
create index arena_matches_status_idx on public.arena_matches (status, started_at desc);

create table public.arena_match_scores (
  match_id uuid not null references public.arena_matches(id) on delete cascade,
  crew_id uuid not null references public.arena_crews(id),
  score int not null default 0 check (score >= 0),
  objectives int not null default 0 check (objectives >= 0),
  updated_at timestamptz not null default now(),
  primary key (match_id, crew_id)
);

create table public.arena_match_events (
  id bigint generated always as identity primary key,
  match_id uuid references public.arena_matches(id) on delete cascade,
  event_id text not null unique,               -- dedupe key
  event_type text not null,
  sequence bigint,
  public_text text,
  payload jsonb not null,
  created_at timestamptz not null default now()
);
create index arena_match_events_match_idx on public.arena_match_events (match_id, id);

create table public.arena_match_snapshots (
  id bigint generated always as identity primary key,
  match_id uuid not null references public.arena_matches(id) on delete cascade,
  sequence bigint not null,
  payload jsonb not null,
  created_at timestamptz not null default now()
);

create table public.arena_player_stats (
  id uuid primary key default gen_random_uuid(),
  game_id text not null references public.arena_games(id),
  roblox_user_id bigint not null,
  display_name text not null,
  is_public boolean not null default false,    -- privacy: only approved profiles are public
  matches_played int not null default 0,
  wins int not null default 0,
  mvps int not null default 0,
  total_score bigint not null default 0,
  updated_at timestamptz not null default now(),
  unique (game_id, roblox_user_id)
);

create table public.arena_match_results (
  match_id uuid primary key references public.arena_matches(id) on delete cascade,
  winner_crew_id uuid references public.arena_crews(id),       -- null = tie
  objective_leader_crew_id uuid references public.arena_crews(id),
  final_scores jsonb not null,                                  -- { crew_slug: score }
  mvp_player_id uuid references public.arena_player_stats(id),
  verified boolean not null default false,                      -- MVP publication gate
  verified_by uuid references auth.users(id),
  verified_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.arena_crew_stats (
  crew_id uuid primary key references public.arena_crews(id) on delete cascade,
  matches_played int not null default 0,
  wins int not null default 0,
  total_score bigint not null default 0,
  updated_at timestamptz not null default now()
);

create table public.arena_broadcasts (
  id uuid primary key default gen_random_uuid(),
  match_id uuid references public.arena_matches(id) on delete cascade,
  tournament_id uuid references public.arena_tournaments(id) on delete cascade,
  provider text not null check (provider in ('youtube','twitch','other')),
  embed_url text not null,
  is_live boolean not null default false,
  created_at timestamptz not null default now()
);

-- ───────────────────────────── spectator tables ─────────────────────────────

create table public.arena_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 2 and 24),
  avatar_url text,
  notifications_enabled boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.arena_predictions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  match_id uuid references public.arena_matches(id) on delete cascade,
  tournament_id uuid references public.arena_tournaments(id) on delete cascade,
  type text not null check (type in ('MATCH_WINNER','MVP','OBJECTIVE_LEADER','FINAL_RANKING','TOURNAMENT_WINNER')),
  choice text not null check (char_length(choice) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((match_id is not null) <> (tournament_id is not null))
);
create unique index arena_predictions_match_uniq on public.arena_predictions (user_id, match_id, type) where match_id is not null;
create unique index arena_predictions_tourn_uniq on public.arena_predictions (user_id, tournament_id, type) where tournament_id is not null;

create table public.arena_prediction_results (
  prediction_id uuid primary key references public.arena_predictions(id) on delete cascade,
  correct boolean,                             -- null = void (tie / cancelled)
  resolved_at timestamptz not null default now()
);

create table public.arena_achievements (
  id text primary key,
  name text not null,
  description text not null
);

create table public.arena_user_achievements (
  user_id uuid not null references auth.users(id) on delete cascade,
  achievement_id text not null references public.arena_achievements(id),
  unlocked_at timestamptz not null default now(),
  primary key (user_id, achievement_id)
);

create table public.arena_leaderboards (
  id uuid primary key default gen_random_uuid(),
  scope text not null check (scope in ('SPECTATOR_DAILY','SPECTATOR_SEASON','CREW_GLOBAL')),
  period_key text not null,
  entries jsonb not null default '[]',
  generated_at timestamptz not null default now(),
  unique (scope, period_key)
);

create table public.arena_favorites (
  user_id uuid not null references auth.users(id) on delete cascade,
  target_type text not null check (target_type in ('CREW','PLAYER')),
  target_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (user_id, target_type, target_id)
);

create table public.arena_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,   -- null = announcement to everyone
  kind text not null,
  title text not null,
  body text,
  href text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index arena_notifications_user_idx on public.arena_notifications (user_id, created_at desc);

create table public.arena_feature_flags (
  key text primary key,
  enabled boolean not null,
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now()
);

create table public.arena_audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  target text,
  meta jsonb not null default '{}',
  created_at timestamptz not null default now()
);

-- ───────────────────────────── seeds (configuration, not statistics) ─────────────────────────────

insert into public.arena_games (id, slug, name, tagline, hero_image)
values ('OMO_RUN','omo-run','OMO RUN','Crew vs crew heists across Lagos.','/game/lagos-danfo.webp');

insert into public.arena_feature_flags (key, enabled) values
  ('predictions', true), ('live_scores', true), ('livestreams', true), ('wagering', false);

insert into public.arena_achievements (id, name, description) values
  ('first_prediction','First Call','Made your first free prediction.'),
  ('first_correct','On The Money','Got your first prediction right.'),
  ('hot_streak_3','Hot Streak','Three correct predictions in a row.');

-- ───────────────────────────── helpers ─────────────────────────────

create or replace function public.arena_flag(p_key text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select enabled from arena_feature_flags where key = p_key), false);
$$;

create or replace function public.arena_award(p_user uuid, p_achievement text) returns void
language plpgsql security definer set search_path = public as $$
declare v_name text;
begin
  insert into arena_user_achievements (user_id, achievement_id) values (p_user, p_achievement)
  on conflict do nothing;
  if found then
    select name into v_name from arena_achievements where id = p_achievement;
    insert into arena_notifications (user_id, kind, title, body, href)
    values (p_user, 'ACHIEVEMENT', 'Achievement unlocked: ' || v_name, null, '/dashboard/achievements');
  end if;
end $$;

-- ───────────────────────────── prediction guards ─────────────────────────────

create or replace function public.arena_enforce_prediction_open() returns trigger
language plpgsql security definer set search_path = public as $$
declare m arena_matches%rowtype; t arena_tournaments%rowtype; v_recent int;
begin
  if not arena_flag('predictions') then raise exception 'predictions_disabled'; end if;

  if tg_op = 'UPDATE' then
    if new.user_id <> old.user_id or new.match_id is distinct from old.match_id
       or new.tournament_id is distinct from old.tournament_id or new.type <> old.type then
      raise exception 'prediction_immutable_fields';
    end if;
    if exists (select 1 from arena_prediction_results where prediction_id = old.id) then
      raise exception 'prediction_already_resolved';
    end if;
  else
    select count(*) into v_recent from arena_predictions
      where user_id = new.user_id and created_at > now() - interval '1 hour';
    if v_recent >= 60 then raise exception 'prediction_rate_limited'; end if;
  end if;

  if new.match_id is not null then
    select * into m from arena_matches where id = new.match_id;
    if not found then raise exception 'match_not_found'; end if;
    if m.status in ('ENDED','CANCELLED') then raise exception 'predictions_closed'; end if;
    if m.status = 'LIVE' and (m.predictions_close_at is null or now() >= m.predictions_close_at) then
      raise exception 'predictions_closed';
    end if;
    if new.type = 'TOURNAMENT_WINNER' then raise exception 'wrong_prediction_target'; end if;
  else
    select * into t from arena_tournaments where id = new.tournament_id;
    if not found then raise exception 'tournament_not_found'; end if;
    if t.status = 'COMPLETED' then raise exception 'predictions_closed'; end if;
    if new.type <> 'TOURNAMENT_WINNER' then raise exception 'wrong_prediction_target'; end if;
  end if;

  new.updated_at := now();
  return new;
end $$;

create trigger arena_predictions_guard before insert or update on public.arena_predictions
for each row execute function public.arena_enforce_prediction_open();

create or replace function public.arena_after_prediction_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform arena_award(new.user_id, 'first_prediction');
  return new;
end $$;

create trigger arena_predictions_award after insert on public.arena_predictions
for each row execute function public.arena_after_prediction_insert();

-- ───────────────────────────── resolution ─────────────────────────────

create or replace function public.arena_resolve_predictions(p_match uuid, p_type text, p_correct_choice text)
returns int language plpgsql security definer set search_path = public as $$
declare r record; v_n int := 0; v_ok boolean; v_last3 int;
begin
  for r in
    select p.id, p.user_id, p.choice from arena_predictions p
    where p.match_id = p_match and p.type = p_type
      and not exists (select 1 from arena_prediction_results x where x.prediction_id = p.id)
  loop
    v_ok := case when p_correct_choice is null then null else (r.choice = p_correct_choice) end;
    insert into arena_prediction_results (prediction_id, correct) values (r.id, v_ok);
    v_n := v_n + 1;
    if v_ok is not null then
      insert into arena_notifications (user_id, kind, title, body, href)
      values (r.user_id, 'PREDICTION',
        case when v_ok then 'Your prediction was correct' else 'Your prediction missed' end,
        null, '/results/' || p_match);
      if v_ok then
        perform arena_award(r.user_id, 'first_correct');
        select count(*) filter (where x.correct) into v_last3 from (
          select pr.correct from arena_prediction_results pr
          join arena_predictions pp on pp.id = pr.prediction_id
          where pp.user_id = r.user_id and pr.correct is not null
          order by pr.resolved_at desc, pr.prediction_id limit 3) x;
        if v_last3 = 3 then perform arena_award(r.user_id, 'hot_streak_3'); end if;
      end if;
    end if;
  end loop;
  return v_n;
end $$;

create or replace function public.arena_refresh_leaderboards() returns void
language plpgsql security definer set search_path = public as $$
declare v_day text := to_char(now() at time zone 'utc','YYYY-MM-DD');
        v_season text := to_char(now() at time zone 'utc','YYYY') || '-Q' || to_char(now() at time zone 'utc','Q');
begin
  insert into arena_leaderboards (scope, period_key, entries, generated_at)
  select 'SPECTATOR_DAILY', v_day, coalesce(jsonb_agg(e order by rnk), '[]'), now() from (
    select row_number() over (order by count(*) filter (where r.correct) desc, count(*) asc, ap.user_id) as rnk,
      jsonb_build_object('rank', row_number() over (order by count(*) filter (where r.correct) desc, count(*) asc, ap.user_id),
        'display_name', ap.display_name,
        'correct', count(*) filter (where r.correct),
        'total', count(*)) as e
    from arena_prediction_results r
    join arena_predictions p on p.id = r.prediction_id
    join arena_profiles ap on ap.user_id = p.user_id
    where r.correct is not null and (r.resolved_at at time zone 'utc')::date = (now() at time zone 'utc')::date
    group by ap.user_id, ap.display_name
    order by rnk limit 50) s
  on conflict (scope, period_key) do update set entries = excluded.entries, generated_at = now();

  insert into arena_leaderboards (scope, period_key, entries, generated_at)
  select 'SPECTATOR_SEASON', v_season, coalesce(jsonb_agg(e order by rnk), '[]'), now() from (
    select row_number() over (order by count(*) filter (where r.correct) desc, count(*) asc, ap.user_id) as rnk,
      jsonb_build_object('rank', row_number() over (order by count(*) filter (where r.correct) desc, count(*) asc, ap.user_id),
        'display_name', ap.display_name,
        'correct', count(*) filter (where r.correct),
        'total', count(*)) as e
    from arena_prediction_results r
    join arena_predictions p on p.id = r.prediction_id
    join arena_profiles ap on ap.user_id = p.user_id
    where r.correct is not null
      and to_char(r.resolved_at at time zone 'utc','YYYY') || '-Q' || to_char(r.resolved_at at time zone 'utc','Q') = v_season
    group by ap.user_id, ap.display_name
    order by rnk limit 50) s
  on conflict (scope, period_key) do update set entries = excluded.entries, generated_at = now();

  insert into arena_leaderboards (scope, period_key, entries, generated_at)
  select 'CREW_GLOBAL', 'ALL', coalesce(jsonb_agg(e order by rnk), '[]'), now() from (
    select row_number() over (order by cs.wins desc, cs.total_score desc, c.id) as rnk,
      jsonb_build_object('rank', row_number() over (order by cs.wins desc, cs.total_score desc, c.id),
        'crew_id', c.id, 'name', c.name, 'slug', c.slug, 'wins', cs.wins,
        'matches', cs.matches_played, 'total_score', cs.total_score) as e
    from arena_crew_stats cs join arena_crews c on c.id = cs.crew_id
    order by rnk limit 50) s
  on conflict (scope, period_key) do update set entries = excluded.entries, generated_at = now();
end $$;

create or replace function public.arena_resolve_match(p_match uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_winner uuid; v_obj uuid; v_win_slug text; v_obj_slug text; v_scores jsonb; r record; v_top int; v_second int;
begin
  if exists (select 1 from arena_match_results where match_id = p_match) then
    return jsonb_build_object('status','already_resolved');
  end if;

  select jsonb_object_agg(c.slug, s.score) into v_scores
  from arena_match_scores s join arena_crews c on c.id = s.crew_id where s.match_id = p_match;
  if v_scores is null then v_scores := '{}'; end if;

  select s.crew_id, s.score into v_winner, v_top from arena_match_scores s
    where s.match_id = p_match order by s.score desc limit 1;
  select s.score into v_second from arena_match_scores s
    where s.match_id = p_match order by s.score desc offset 1 limit 1;
  if v_second is not null and v_second = v_top then v_winner := null; end if;   -- tie => void

  select s.crew_id, s.objectives into v_obj, v_top from arena_match_scores s
    where s.match_id = p_match order by s.objectives desc limit 1;
  select s.objectives into v_second from arena_match_scores s
    where s.match_id = p_match order by s.objectives desc offset 1 limit 1;
  if v_second is not null and v_second = v_top then v_obj := null; end if;

  insert into arena_match_results (match_id, winner_crew_id, objective_leader_crew_id, final_scores)
  values (p_match, v_winner, v_obj, v_scores);

  for r in select s.crew_id, s.score from arena_match_scores s where s.match_id = p_match loop
    insert into arena_crew_stats (crew_id, matches_played, wins, total_score)
    values (r.crew_id, 1, case when r.crew_id = v_winner then 1 else 0 end, r.score)
    on conflict (crew_id) do update set
      matches_played = arena_crew_stats.matches_played + 1,
      wins = arena_crew_stats.wins + excluded.wins,
      total_score = arena_crew_stats.total_score + excluded.total_score,
      updated_at = now();
  end loop;

  select slug into v_win_slug from arena_crews where id = v_winner;
  select slug into v_obj_slug from arena_crews where id = v_obj;
  perform arena_resolve_predictions(p_match, 'MATCH_WINNER', v_win_slug);
  perform arena_resolve_predictions(p_match, 'FINAL_RANKING', v_win_slug);
  perform arena_resolve_predictions(p_match, 'OBJECTIVE_LEADER', v_obj_slug);
  perform arena_refresh_leaderboards();
  return jsonb_build_object('status','resolved','winner', v_win_slug);
end $$;

-- MVP is published only after an admin verifies it (route enforces is_admin; execute is service_role only).
create or replace function public.arena_verify_mvp(p_match uuid, p_player uuid, p_admin uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  update arena_match_results set mvp_player_id = p_player, verified = true,
    verified_by = p_admin, verified_at = now() where match_id = p_match;
  if not found then raise exception 'result_not_found'; end if;
  update arena_player_stats set mvps = mvps + 1, updated_at = now() where id = p_player;
  perform arena_resolve_predictions(p_match, 'MVP', p_player::text);
  insert into arena_audit_logs (actor_id, action, target, meta)
  values (p_admin, 'MVP_VERIFIED', p_match::text, jsonb_build_object('player', p_player));
  perform arena_refresh_leaderboards();
  return jsonb_build_object('status','verified');
end $$;


-- Admin cancel: closes the match and voids every open prediction (correct = null, no accuracy impact).
create or replace function public.arena_cancel_match(p_match uuid, p_admin uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t text;
begin
  update arena_matches set status = 'CANCELLED', ended_at = now()
    where id = p_match and status in ('SCHEDULED','LIVE');
  if not found then return jsonb_build_object('status','not_cancellable'); end if;
  foreach t in array array['MATCH_WINNER','FINAL_RANKING','OBJECTIVE_LEADER','MVP'] loop
    perform arena_resolve_predictions(p_match, t, null);
  end loop;
  insert into arena_audit_logs (actor_id, action, target) values (p_admin, 'MATCH_CANCELLED', p_match::text);
  return jsonb_build_object('status','cancelled');
end $$;

create or replace function public.arena_my_standing() returns table (scope text, rank bigint, correct bigint, total bigint)
language sql stable security definer set search_path = public as $$
  with day as (
    select p.user_id, count(*) filter (where r.correct) c, count(*) t from arena_prediction_results r
    join arena_predictions p on p.id = r.prediction_id
    where r.correct is not null and (r.resolved_at at time zone 'utc')::date = (now() at time zone 'utc')::date group by p.user_id),
  season as (
    select p.user_id, count(*) filter (where r.correct) c, count(*) t from arena_prediction_results r
    join arena_predictions p on p.id = r.prediction_id
    where r.correct is not null
      and to_char(r.resolved_at at time zone 'utc','YYYY') || '-Q' || to_char(r.resolved_at at time zone 'utc','Q')
        = to_char(now() at time zone 'utc','YYYY') || '-Q' || to_char(now() at time zone 'utc','Q')
    group by p.user_id),
  d as (select user_id, c, t, rank() over (order by c desc, t asc) rk from day),
  s as (select user_id, c, t, rank() over (order by c desc, t asc) rk from season)
  select 'SPECTATOR_DAILY'::text, d.rk, d.c, d.t from d where d.user_id = auth.uid()
  union all
  select 'SPECTATOR_SEASON'::text, s.rk, s.c, s.t from s where s.user_id = auth.uid();
$$;

-- ───────────────────────────── telemetry ingestion (atomic) ─────────────────────────────
-- Called only by the server route with the service role after auth + schema validation.
-- Returns: { status: applied | duplicate | out_of_order | ignored | rejected, ... }

create or replace function public.arena_ingest_event(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_game text := p->>'game_id';
  v_type text := p->>'event_type';
  v_event_id text := p->>'event_id';
  v_ext text := p->>'match_id';
  v_server text := p->>'server_id';
  v_seq bigint := coalesce((p->>'sequence')::bigint, 0);
  v_window int;
  v_server_ref uuid;
  v_match arena_matches%rowtype;
  v_crew jsonb;
  v_crew_id uuid;
  v_n int;
  v_status text;
begin
  select prediction_window_seconds into v_window from arena_games where id = v_game and enabled;
  if not found then return jsonb_build_object('status','rejected','reason','unknown_game'); end if;

  if v_server is not null then
    insert into arena_servers (game_id, server_id, place_id, human_players, ai_participants)
    values (v_game, v_server, nullif(p->>'place_id','')::bigint,
            coalesce((p->>'human_players')::int,0), coalesce((p->>'ai_participants')::int,0))
    on conflict (game_id, server_id) do update set
      status = 'ONLINE', last_heartbeat_at = now(),
      place_id = coalesce(excluded.place_id, arena_servers.place_id),
      human_players = case when p ? 'human_players' then excluded.human_players else arena_servers.human_players end,
      ai_participants = case when p ? 'ai_participants' then excluded.ai_participants else arena_servers.ai_participants end
    returning id into v_server_ref;
  end if;

  if v_type in ('SERVER_REGISTER','HEARTBEAT') then
    return jsonb_build_object('status','applied');
  end if;

  if v_ext is null or v_event_id is null then
    return jsonb_build_object('status','rejected','reason','missing_match_or_event_id');
  end if;

  insert into arena_matches (game_id, external_match_id, server_ref, map, title, status)
  values (v_game, v_ext, v_server_ref, p->>'map', p->>'title', 'SCHEDULED')
  on conflict (game_id, external_match_id) do nothing;
  select * into v_match from arena_matches where game_id = v_game and external_match_id = v_ext for update;

  -- dedupe (global by event_id)
  insert into arena_match_events (match_id, event_id, event_type, sequence, payload, public_text)
  values (v_match.id, v_event_id, v_type, v_seq, p,
          case when v_type = 'HIGHLIGHT' then left(regexp_replace(coalesce(p->>'text',''), '[\r\n\t]+', ' ', 'g'), 140) end)
  on conflict (event_id) do nothing;
  get diagnostics v_n = row_count;
  if v_n = 0 then return jsonb_build_object('status','duplicate','match_id',v_match.id); end if;

  if v_match.status in ('ENDED','CANCELLED') then
    return jsonb_build_object('status','ignored','reason','match_closed','match_id',v_match.id);
  end if;

  -- highlights are order-independent; everything else must advance the sequence
  if v_type <> 'HIGHLIGHT' and v_type <> 'MATCH_END' and v_seq <= v_match.last_sequence then
    delete from arena_match_events where event_id = v_event_id;
    return jsonb_build_object('status','out_of_order','match_id',v_match.id,'last_sequence',v_match.last_sequence);
  end if;

  if v_type in ('MATCH_INIT','MATCH_START','MATCH_SNAPSHOT','SCORE_UPDATE','MATCH_END') and p ? 'crews' then
    for v_crew in select * from jsonb_array_elements(p->'crews') loop
      insert into arena_crews (game_id, slug, name)
      values (v_game, v_crew->>'crew_id', coalesce(v_crew->>'name', v_crew->>'crew_id'))
      on conflict (game_id, slug) do update set name = coalesce(nullif(excluded.name,''), arena_crews.name)
      returning id into v_crew_id;
      if v_type = 'MATCH_INIT' then
        -- lobby: link crews to the match at 0-0 so predictions can open before the start
        insert into arena_match_scores (match_id, crew_id, score, objectives)
        values (v_match.id, v_crew_id, 0, 0) on conflict (match_id, crew_id) do nothing;
      else
        insert into arena_match_scores (match_id, crew_id, score, objectives)
        values (v_match.id, v_crew_id, coalesce((v_crew->>'score')::int,0), coalesce((v_crew->>'objectives')::int,0))
        on conflict (match_id, crew_id) do update set
          score = excluded.score, objectives = excluded.objectives, updated_at = now();
      end if;
    end loop;
  end if;

  v_status := v_match.status;
  if v_type = 'MATCH_START' or (v_type = 'MATCH_SNAPSHOT' and p->>'status' = 'LIVE') or v_type = 'SCORE_UPDATE' then
    v_status := 'LIVE';
  end if;

  update arena_matches set
    status = v_status,
    server_ref = coalesce(v_server_ref, server_ref),
    map = coalesce(p->>'map', map),
    title = coalesce(p->>'title', title),
    started_at = case when v_status = 'LIVE' then coalesce(started_at, now()) else started_at end,
    predictions_close_at = case when v_status = 'LIVE' and predictions_close_at is null
                                then now() + make_interval(secs => v_window) else predictions_close_at end,
    remaining_seconds = case when p ? 'remaining_seconds' then (p->>'remaining_seconds')::int else remaining_seconds end,
    human_players = case when p ? 'human_players' then (p->>'human_players')::int else human_players end,
    ai_participants = case when p ? 'ai_participants' then (p->>'ai_participants')::int else ai_participants end,
    last_sequence = greatest(last_sequence, v_seq),
    last_event_at = now()
  where id = v_match.id;

  if v_type = 'MATCH_SNAPSHOT' then
    insert into arena_match_snapshots (match_id, sequence, payload) values (v_match.id, v_seq, p);
  end if;

  if v_type = 'MATCH_END' then
    update arena_matches set status = 'ENDED', ended_at = now(), remaining_seconds = 0 where id = v_match.id;
    perform arena_resolve_match(v_match.id);
  end if;

  return jsonb_build_object('status','applied','match_id',v_match.id);
end $$;

-- ───────────────────────────── RLS ─────────────────────────────

do $$
declare t text;
begin
  foreach t in array array['arena_games','arena_servers','arena_crews','arena_tournaments','arena_matches',
    'arena_match_scores','arena_match_events','arena_match_snapshots','arena_player_stats','arena_match_results',
    'arena_crew_stats','arena_broadcasts','arena_profiles','arena_predictions','arena_prediction_results',
    'arena_achievements','arena_user_achievements','arena_leaderboards','arena_favorites','arena_notifications',
    'arena_feature_flags','arena_audit_logs']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('create policy "admins read %1$s" on public.%1$I for select to authenticated using (public.is_admin(auth.uid()))', t);
  end loop;
end $$;

-- public read (scores are public by design; no personal data lives in these tables)
do $$
declare t text;
begin
  foreach t in array array['arena_games','arena_crews','arena_tournaments','arena_matches','arena_match_scores',
    'arena_match_results','arena_crew_stats','arena_broadcasts','arena_achievements','arena_leaderboards','arena_feature_flags']
  loop
    execute format('grant select on public.%I to anon, authenticated', t);
    execute format('create policy "public read %1$s" on public.%1$I for select to anon, authenticated using (true)', t);
  end loop;
end $$;

-- only approved player profiles are public
grant select on public.arena_player_stats to anon, authenticated;
create policy "public read approved players" on public.arena_player_stats for select to anon, authenticated using (is_public);

-- public-safe timeline view (no payloads, no server ids)
create view public.arena_match_timeline as
  select e.id, e.match_id, e.event_type, e.public_text, e.created_at
  from public.arena_match_events e
  where e.event_type in ('MATCH_START','MATCH_END') or (e.event_type = 'HIGHLIGHT' and e.public_text is not null);
grant select on public.arena_match_timeline to anon, authenticated;

-- own data
grant select, insert, update on public.arena_profiles to authenticated;
create policy "own profile read" on public.arena_profiles for select to authenticated using (user_id = auth.uid());
create policy "own profile insert" on public.arena_profiles for insert to authenticated with check (user_id = auth.uid());
create policy "own profile update" on public.arena_profiles for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update on public.arena_predictions to authenticated;
create policy "own predictions read" on public.arena_predictions for select to authenticated using (user_id = auth.uid());
create policy "own predictions insert" on public.arena_predictions for insert to authenticated with check (user_id = auth.uid());
create policy "own predictions update" on public.arena_predictions for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select on public.arena_prediction_results to authenticated;
create policy "own prediction results" on public.arena_prediction_results for select to authenticated
  using (exists (select 1 from public.arena_predictions p where p.id = prediction_id and p.user_id = auth.uid()));

grant select on public.arena_user_achievements to authenticated;
create policy "own achievements" on public.arena_user_achievements for select to authenticated using (user_id = auth.uid());

grant select, insert, delete on public.arena_favorites to authenticated;
create policy "own favorites read" on public.arena_favorites for select to authenticated using (user_id = auth.uid());
create policy "own favorites insert" on public.arena_favorites for insert to authenticated with check (user_id = auth.uid());
create policy "own favorites delete" on public.arena_favorites for delete to authenticated using (user_id = auth.uid());

grant select, update on public.arena_notifications to authenticated;
create policy "own notifications read" on public.arena_notifications for select to authenticated
  using (user_id = auth.uid() or user_id is null);
create policy "own notifications update" on public.arena_notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- admin writes
grant update on public.arena_feature_flags to authenticated;
create policy "admins write flags" on public.arena_feature_flags for update to authenticated
  using (public.is_admin(auth.uid())) with check (public.is_admin(auth.uid()) and key <> 'wagering');

-- admin: read-only views of internal tables are granted via the "admins read" policies above
grant select on public.arena_servers, public.arena_match_events, public.arena_match_snapshots, public.arena_audit_logs to authenticated;

-- function privileges: internal functions are service_role only
revoke all on function public.arena_ingest_event(jsonb) from public, anon, authenticated;
revoke all on function public.arena_resolve_match(uuid) from public, anon, authenticated;
revoke all on function public.arena_verify_mvp(uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function public.arena_resolve_predictions(uuid, text, text) from public, anon, authenticated;
revoke all on function public.arena_refresh_leaderboards() from public, anon, authenticated;
revoke all on function public.arena_award(uuid, text) from public, anon, authenticated;
revoke all on function public.arena_cancel_match(uuid, uuid) from public, anon, authenticated;
grant execute on function public.arena_ingest_event(jsonb), public.arena_resolve_match(uuid),
  public.arena_verify_mvp(uuid, uuid, uuid), public.arena_refresh_leaderboards(),
  public.arena_cancel_match(uuid, uuid) to service_role;
grant execute on function public.arena_my_standing() to authenticated;
grant execute on function public.arena_flag(text) to anon, authenticated;

-- realtime (live scores without refresh)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.arena_matches, public.arena_match_scores;
  end if;
end $$;
