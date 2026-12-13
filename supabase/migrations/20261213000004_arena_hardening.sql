-- Hosted Supabase gives anon/authenticated broad default privileges on new public objects.
-- Strip every arena_ table/view back to nothing, then re-grant only what the app needs.
-- RLS policies remain the second line of defence.

do $$
declare r record;
begin
  for r in
    select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname like 'arena\_%' and c.relkind in ('r','v')
  loop
    execute format('revoke all on public.%I from anon, authenticated', r.relname);
  end loop;
end $$;

-- public, read-only
grant select on public.arena_games, public.arena_crews, public.arena_tournaments, public.arena_matches,
  public.arena_match_scores, public.arena_match_results, public.arena_crew_stats, public.arena_broadcasts,
  public.arena_achievements, public.arena_leaderboards, public.arena_feature_flags, public.arena_player_stats,
  public.arena_match_timeline, public.arena_prediction_splits, public.arena_token_settings, public.arena_perks
  to anon, authenticated;

-- signed-in users: own data (RLS limits rows)
grant select, insert, update on public.arena_profiles, public.arena_predictions to authenticated;
grant select on public.arena_prediction_results, public.arena_user_achievements,
  public.arena_token_wallets, public.arena_token_ledger, public.arena_token_orders, public.arena_age_attestations to authenticated;
grant select, insert, delete on public.arena_favorites to authenticated;
grant select, update on public.arena_notifications to authenticated;
grant update on public.arena_feature_flags to authenticated;                -- admin-only via policy; 'wagering' blocked

-- admin console reads (policies require is_admin)
grant select on public.arena_servers, public.arena_match_events, public.arena_match_snapshots, public.arena_audit_logs to authenticated;
