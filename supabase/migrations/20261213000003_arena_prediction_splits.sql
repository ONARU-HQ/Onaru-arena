-- Public, anonymous prediction split per match (counts only; no user ids).
create view public.arena_prediction_splits as
  select match_id, choice, count(*)::int as n
  from public.arena_predictions
  where type = 'MATCH_WINNER' and match_id is not null
  group by match_id, choice;
grant select on public.arena_prediction_splits to anon, authenticated;
