-- ONARU ARENA: verified Roblox account link (one Roblox account <-> one Arena account).
-- Verification is done server-side (a code placed in the Roblox profile "About"); only the service role
-- ever writes this table, so a signed-in user cannot claim a Roblox account by calling the REST API.
-- Additive only: no existing table is changed.

create table public.arena_roblox_links (
  user_id uuid primary key references auth.users(id) on delete cascade,
  roblox_user_id bigint unique,
  roblox_username text,
  roblox_display_name text,
  linked_at timestamptz,
  pending_roblox_user_id bigint,
  pending_roblox_username text,
  pending_code text,
  pending_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.arena_roblox_links enable row level security;

create policy arena_roblox_links_select_own on public.arena_roblox_links
  for select to authenticated using (user_id = (select auth.uid()));

revoke all on public.arena_roblox_links from public, anon, authenticated;
-- the signed-in user may read their own linked identity, never the pending code columns
grant select (user_id, roblox_user_id, roblox_username, roblox_display_name, linked_at) on public.arena_roblox_links to authenticated;
grant all on public.arena_roblox_links to service_role;
