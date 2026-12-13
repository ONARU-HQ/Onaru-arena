-- Crew kill totals per match (crew aggregates only; no per-player data).
alter table public.arena_match_scores add column if not exists kills int not null default 0 check (kills >= 0);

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
        insert into arena_match_scores (match_id, crew_id, score, objectives, kills)
        values (v_match.id, v_crew_id, 0, 0, 0) on conflict (match_id, crew_id) do nothing;
      else
        insert into arena_match_scores (match_id, crew_id, score, objectives, kills)
        values (v_match.id, v_crew_id, coalesce((v_crew->>'score')::int,0), coalesce((v_crew->>'objectives')::int,0), coalesce((v_crew->>'kills')::int,0))
        on conflict (match_id, crew_id) do update set
          score = excluded.score, objectives = excluded.objectives, kills = excluded.kills, updated_at = now();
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
