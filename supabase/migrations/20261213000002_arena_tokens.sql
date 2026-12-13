-- ONARU ARENA — Naira → ONARU token purchases (perks only)
-- Scope guard: tokens are an in-app balance for perks. There is deliberately NO ledger kind for
-- prediction payouts, withdrawals or transfers, so tokens cannot be won, staked or cashed out.

do $$ begin
  if to_regclass('public.arena_feature_flags') is null then raise exception 'run 20261213000001_arena_core first'; end if;
end $$;

insert into public.arena_feature_flags (key, enabled) values ('token_purchases', false) on conflict do nothing;

-- singleton settings. tokens_per_ngn NULL = purchases closed. Rate is set by an admin, never hard-coded.
create table public.arena_token_settings (
  id int primary key default 1 check (id = 1),
  tokens_per_ngn numeric(24,6) check (tokens_per_ngn > 0),
  min_ngn int not null default 1000 check (min_ngn > 0),
  max_ngn int not null default 50000,
  daily_limit_ngn int not null default 100000,
  updated_by uuid,
  updated_at timestamptz not null default now(),
  check (max_ngn >= min_ngn)
);
insert into public.arena_token_settings (id) values (1);

create table public.arena_age_attestations (
  user_id uuid primary key references auth.users(id) on delete cascade,
  attested_18_at timestamptz not null default now(),
  verified_at timestamptz,              -- set only via a signed TRYSA identity event
  verified_ref text
);

create table public.arena_token_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  ngn_kobo bigint not null check (ngn_kobo > 0),
  tokens_per_ngn numeric(24,6) not null,            -- rate locked when the order is created
  tokens numeric(24,6) not null check (tokens > 0),
  status text not null default 'PENDING' check (status in ('PENDING','PAID','FAILED','EXPIRED','MISMATCH')),
  provider_ref text unique,                          -- TRYSA/TrysPay payment reference
  checkout_url text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '1 hour',
  paid_at timestamptz
);
create index arena_token_orders_user_idx on public.arena_token_orders (user_id, created_at desc);

create table public.arena_token_wallets (
  user_id uuid primary key references auth.users(id) on delete cascade,
  balance numeric(24,6) not null default 0 check (balance >= 0),
  updated_at timestamptz not null default now()
);

create table public.arena_perks (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  price_tokens numeric(24,6) not null check (price_tokens > 0),
  enabled boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.arena_token_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('PURCHASE','PERK_SPEND','REFUND','ADJUSTMENT')),
  amount numeric(24,6) not null,
  balance_after numeric(24,6) not null check (balance_after >= 0),
  order_id uuid references public.arena_token_orders(id),
  perk_id uuid references public.arena_perks(id),
  note text,
  created_at timestamptz not null default now(),
  check ((kind = 'PURCHASE' and amount > 0 and order_id is not null) or (kind = 'PERK_SPEND' and amount < 0) or kind in ('REFUND','ADJUSTMENT'))
);
create unique index arena_token_ledger_one_credit_per_order on public.arena_token_ledger (order_id) where kind = 'PURCHASE';
create index arena_token_ledger_user_idx on public.arena_token_ledger (user_id, id desc);

-- append-only ledger
create function public.arena_ledger_immutable() returns trigger language plpgsql set search_path = public as $$
begin raise exception 'ledger is append-only'; end $$;
create trigger arena_ledger_no_update before update or delete on public.arena_token_ledger
  for each row execute function public.arena_ledger_immutable();

-- ───────────────────────────── functions (service_role only) ─────────────────────────────

create function public.arena_create_token_order(p_user uuid, p_ngn_kobo bigint, p_require_verified boolean default true)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s arena_token_settings; a arena_age_attestations; spent bigint; o arena_token_orders; tok numeric;
begin
  if not arena_flag('token_purchases') then return jsonb_build_object('error','purchases_closed'); end if;
  select * into s from arena_token_settings where id = 1;
  if s.tokens_per_ngn is null then return jsonb_build_object('error','rate_not_set'); end if;
  select * into a from arena_age_attestations where user_id = p_user;
  if a.user_id is null then return jsonb_build_object('error','age_attestation_required'); end if;
  if p_require_verified and a.verified_at is null then return jsonb_build_object('error','identity_verification_required'); end if;
  if p_ngn_kobo % 100 <> 0 or p_ngn_kobo < s.min_ngn::bigint * 100 or p_ngn_kobo > s.max_ngn::bigint * 100 then
    return jsonb_build_object('error','amount_out_of_range','min_ngn',s.min_ngn,'max_ngn',s.max_ngn);
  end if;
  select coalesce(sum(ngn_kobo),0) into spent from arena_token_orders
   where user_id = p_user and created_at > now() - interval '24 hours'
     and (status = 'PAID' or (status = 'PENDING' and expires_at > now()));
  if spent + p_ngn_kobo > s.daily_limit_ngn::bigint * 100 then return jsonb_build_object('error','daily_limit_reached'); end if;
  tok := round((p_ngn_kobo / 100.0) * s.tokens_per_ngn, 6);
  insert into arena_token_orders (user_id, ngn_kobo, tokens_per_ngn, tokens) values (p_user, p_ngn_kobo, s.tokens_per_ngn, tok) returning * into o;
  return jsonb_build_object('order_id', o.id, 'tokens', o.tokens, 'ngn_kobo', o.ngn_kobo, 'tokens_per_ngn', o.tokens_per_ngn);
end $$;

create function public.arena_attach_checkout(p_order uuid, p_provider_ref text, p_url text)
returns void language sql security definer set search_path = public as $$
  update arena_token_orders set provider_ref = p_provider_ref, checkout_url = p_url where id = p_order and status = 'PENDING';
$$;

-- Idempotent: a repeated webhook for the same order credits exactly once.
create function public.arena_credit_order(p_order uuid, p_provider_ref text, p_paid_kobo bigint, p_currency text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare o arena_token_orders; bal numeric;
begin
  select * into o from arena_token_orders where id = p_order for update;
  if o.id is null then return jsonb_build_object('status','unknown_order'); end if;
  if o.status = 'PAID' then return jsonb_build_object('status','already_paid'); end if;
  if o.provider_ref is not null and o.provider_ref <> p_provider_ref then
    insert into arena_audit_logs (action, target, meta) values ('TOKEN_ORDER_REF_MISMATCH', o.id::text, jsonb_build_object('got', p_provider_ref));
    return jsonb_build_object('status','reference_mismatch');
  end if;
  if upper(p_currency) <> 'NGN' or p_paid_kobo <> o.ngn_kobo then
    update arena_token_orders set status = 'MISMATCH' where id = o.id;
    insert into arena_audit_logs (action, target, meta) values ('TOKEN_ORDER_AMOUNT_MISMATCH', o.id::text,
      jsonb_build_object('expected_kobo', o.ngn_kobo, 'paid_kobo', p_paid_kobo, 'currency', p_currency));
    return jsonb_build_object('status','amount_mismatch');
  end if;
  insert into arena_token_wallets (user_id, balance) values (o.user_id, o.tokens)
    on conflict (user_id) do update set balance = arena_token_wallets.balance + excluded.balance, updated_at = now()
    returning balance into bal;
  insert into arena_token_ledger (user_id, kind, amount, balance_after, order_id, note)
    values (o.user_id, 'PURCHASE', o.tokens, bal, o.id, 'Naira purchase');
  update arena_token_orders set status = 'PAID', paid_at = now(), provider_ref = coalesce(provider_ref, p_provider_ref) where id = o.id;
  insert into arena_notifications (user_id, kind, title, body, href)
    values (o.user_id, 'TOKENS', 'Tokens added', trim(to_char(o.tokens, 'FM999,999,999,990.######')) || ' ONARU added to your wallet.', '/wallet');
  return jsonb_build_object('status','credited','tokens',o.tokens,'balance',bal);
end $$;

create function public.arena_mark_order(p_order uuid, p_status text)
returns void language sql security definer set search_path = public as $$
  update arena_token_orders set status = p_status where id = p_order and status = 'PENDING' and p_status in ('FAILED','EXPIRED');
$$;

create function public.arena_spend_tokens(p_user uuid, p_perk uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare pk arena_perks; w arena_token_wallets; bal numeric;
begin
  select * into pk from arena_perks where id = p_perk and enabled;
  if pk.id is null then return jsonb_build_object('error','perk_unavailable'); end if;
  select * into w from arena_token_wallets where user_id = p_user for update;
  if w.user_id is null or w.balance < pk.price_tokens then return jsonb_build_object('error','insufficient_balance'); end if;
  bal := w.balance - pk.price_tokens;
  update arena_token_wallets set balance = bal, updated_at = now() where user_id = p_user;
  insert into arena_token_ledger (user_id, kind, amount, balance_after, perk_id, note) values (p_user, 'PERK_SPEND', -pk.price_tokens, bal, pk.id, pk.name);
  return jsonb_build_object('status','spent','balance',bal);
end $$;

create function public.arena_mark_verified(p_user uuid, p_ref text)
returns void language sql security definer set search_path = public as $$
  update arena_age_attestations set verified_at = now(), verified_ref = p_ref where user_id = p_user;
$$;

-- ───────────────────────────── security ─────────────────────────────

do $$ declare t text; begin
  foreach t in array array['arena_token_settings','arena_age_attestations','arena_token_orders','arena_token_wallets','arena_token_ledger','arena_perks']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('create policy "admins read %1$s" on public.%1$I for select to authenticated using (public.is_admin(auth.uid()))', t);
  end loop;
end $$;

grant select on public.arena_token_wallets, public.arena_token_ledger, public.arena_token_orders, public.arena_age_attestations to authenticated;
create policy "own wallet" on public.arena_token_wallets for select to authenticated using (user_id = auth.uid());
create policy "own ledger" on public.arena_token_ledger for select to authenticated using (user_id = auth.uid());
create policy "own orders" on public.arena_token_orders for select to authenticated using (user_id = auth.uid());
create policy "own attestation" on public.arena_age_attestations for select to authenticated using (user_id = auth.uid());
-- buyers may read the public rate + limits and the perk catalogue
grant select on public.arena_token_settings, public.arena_perks to anon, authenticated;
create policy "public read settings" on public.arena_token_settings for select to anon, authenticated using (true);
create policy "public read perks" on public.arena_perks for select to anon, authenticated using (enabled);

revoke all on function public.arena_create_token_order(uuid, bigint, boolean) from public, anon, authenticated;
revoke all on function public.arena_attach_checkout(uuid, text, text) from public, anon, authenticated;
revoke all on function public.arena_credit_order(uuid, text, bigint, text) from public, anon, authenticated;
revoke all on function public.arena_mark_order(uuid, text) from public, anon, authenticated;
revoke all on function public.arena_spend_tokens(uuid, uuid) from public, anon, authenticated;
revoke all on function public.arena_mark_verified(uuid, text) from public, anon, authenticated;
grant execute on function public.arena_create_token_order(uuid, bigint, boolean), public.arena_attach_checkout(uuid, text, text),
  public.arena_credit_order(uuid, text, bigint, text), public.arena_mark_order(uuid, text), public.arena_spend_tokens(uuid, uuid),
  public.arena_mark_verified(uuid, text) to service_role;
