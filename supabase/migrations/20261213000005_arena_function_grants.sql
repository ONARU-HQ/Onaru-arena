-- Trigger/helper functions must not be callable through the REST API (/rest/v1/rpc).
-- Triggers fire regardless of EXECUTE privileges; only arena_my_standing is a client RPC (signed-in users).
revoke all on function public.arena_after_prediction_insert() from public, anon, authenticated;
revoke all on function public.arena_enforce_prediction_open() from public, anon, authenticated;
revoke all on function public.arena_flag(text) from public, anon, authenticated;
grant execute on function public.arena_flag(text) to service_role;
revoke all on function public.arena_my_standing() from public, anon;
grant execute on function public.arena_my_standing() to authenticated;
