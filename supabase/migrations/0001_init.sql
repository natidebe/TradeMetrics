-- TradeMetrics Web: initial schema, RLS, analytics functions, storage policies.
-- Run once in Supabase Dashboard > SQL Editor (or via supabase db push).

create extension if not exists pgcrypto;

do $$ begin
  create type public.trade_direction as enum ('long', 'short');
exception when duplicate_object then null; end $$;

create table if not exists public.profiles (
  user_id           uuid primary key references auth.users(id) on delete cascade,
  display_name      text,
  timezone          text not null default 'UTC',
  -- A trade is a Win above +threshold, a Loss below -threshold, else Breakeven (Excel: 0.2%)
  win_threshold_pct numeric(6,3) not null default 0.2 check (win_threshold_pct >= 0),
  created_at        timestamptz not null default now()
);

create table if not exists public.accounts (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name             text not null,
  currency         text not null default 'USD',
  starting_balance numeric(14,2),
  archived_at      timestamptz,
  created_at       timestamptz not null default now(),
  unique (user_id, name),
  unique (id, user_id)
);

create table if not exists public.sessions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name       text not null check (length(btrim(name)) between 1 and 40),
  sort_order int  not null default 0,
  archived_at timestamptz,
  unique (user_id, name),
  unique (id, user_id)
);
create table if not exists public.setups (like public.sessions including all);
create table if not exists public.emotions (like public.sessions including all);

alter table public.setups   drop constraint if exists setups_user_fk;
alter table public.setups   add constraint setups_user_fk   foreign key (user_id) references auth.users(id) on delete cascade;
alter table public.emotions drop constraint if exists emotions_user_fk;
alter table public.emotions add constraint emotions_user_fk foreign key (user_id) references auth.users(id) on delete cascade;

create table if not exists public.trades (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  account_id  uuid,
  trade_date  date not null,
  trade_time  time,
  symbol      text not null check (symbol = upper(btrim(symbol)) and length(symbol) between 1 and 20),
  session_id  uuid,
  setup_id    uuid,
  emotion_id  uuid,
  direction   public.trade_direction not null,
  -- percent points of account: 0.6 means +0.6%  (Excel stored 0.006)
  result_pct  numeric(8,3) not null check (result_pct between -100 and 1000),
  plan_followed boolean,
  note        text check (length(note) <= 4000),
  before_path text,
  after_path  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  constraint trades_account_fk foreign key (account_id, user_id) references public.accounts(id, user_id) on delete set null (account_id),
  constraint trades_session_fk foreign key (session_id, user_id) references public.sessions(id, user_id) on delete set null (session_id),
  constraint trades_setup_fk   foreign key (setup_id,   user_id) references public.setups(id,   user_id) on delete set null (setup_id),
  constraint trades_emotion_fk foreign key (emotion_id, user_id) references public.emotions(id, user_id) on delete set null (emotion_id)
);

create index if not exists trades_user_date_idx    on public.trades (user_id, trade_date desc) where deleted_at is null;
create index if not exists trades_user_symbol_idx  on public.trades (user_id, symbol)          where deleted_at is null;
create index if not exists trades_user_updated_idx on public.trades (user_id, updated_at);

create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

drop trigger if exists trades_touch on public.trades;
create trigger trades_touch before update on public.trades
for each row execute function public.touch_updated_at();

create or replace function public.seed_user_defaults(uid uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (user_id) values (uid) on conflict do nothing;
  insert into accounts (user_id, name) values (uid, 'Main') on conflict do nothing;
  insert into sessions (user_id, name, sort_order)
    select uid, n, o from unnest(array['Asian','London','New York','London/NY Overlap']) with ordinality as s(n, o)
    on conflict do nothing;
  insert into setups (user_id, name, sort_order)
    select uid, n, o from unnest(array['FVG','IFVG','Order Block','Breaker Block','Liquidity Sweep','BOS','CHoCH',
      '15m MSS','5m MSS','Displacement','5m Engulf','15m Engulf','Other']) with ordinality as s(n, o)
    on conflict do nothing;
  insert into emotions (user_id, name, sort_order)
    select uid, n, o from unnest(array['Calm','Confident','Focused','Hesitant','FOMO','Revenge','Frustrated',
      'Bored','Overconfident','Fearful','Neutral']) with ordinality as s(n, o)
    on conflict do nothing;
end $$;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin perform public.seed_user_defaults(new.id); return new; end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.accounts enable row level security;
alter table public.sessions enable row level security;
alter table public.setups   enable row level security;
alter table public.emotions enable row level security;
alter table public.trades   enable row level security;

drop policy if exists own_profile on public.profiles;
create policy own_profile on public.profiles for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

do $$
declare t text;
begin
  foreach t in array array['accounts','sessions','setups','emotions','trades'] loop
    execute format('drop policy if exists own_rows on public.%I', t);
    execute format($p$create policy own_rows on public.%I for all to authenticated
                      using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))$p$, t);
  end loop;
end $$;

revoke all on all tables in schema public from anon;

create or replace view public.trade_facts with (security_invoker = true) as
select
  t.id, t.user_id, t.account_id, t.trade_date, t.trade_time, t.symbol, t.direction,
  t.result_pct, t.plan_followed, t.note, t.before_path, t.after_path, t.created_at, t.updated_at,
  t.session_id, t.setup_id, t.emotion_id,
  s.name  as session_name,
  su.name as setup_name,
  e.name  as emotion_name,
  case when t.result_pct >  p.win_threshold_pct then 'win'
       when t.result_pct < -p.win_threshold_pct then 'loss'
       else 'breakeven' end as result,
  to_char(t.trade_date, 'Dy')                                    as weekday,
  to_char(t.trade_date, 'IYYY') || '-W' || to_char(t.trade_date, 'IW') as iso_week,
  to_char(t.trade_date, 'Mon YYYY')                              as month_label
from public.trades t
join public.profiles p on p.user_id = t.user_id
left join public.sessions s  on s.id  = t.session_id
left join public.setups   su on su.id = t.setup_id
left join public.emotions e  on e.id  = t.emotion_id
where t.deleted_at is null;

create or replace function public.dashboard_kpis(
  p_from date default null, p_to date default null, p_account uuid default null)
returns table (
  total_trades int, wins int, losses int, breakevens int,
  win_rate numeric, day_win_rate numeric, expectancy numeric, profit_factor numeric,
  net_pct numeric, avg_win numeric, avg_loss numeric, best_trade numeric, worst_trade numeric,
  max_win_streak int, max_loss_streak int, days_traded int, max_drawdown numeric, best_session text)
language sql stable security invoker set search_path = public as $$
  with t as (
    select f.*, row_number() over (order by f.trade_date, f.trade_time nulls first, f.created_at, f.id) rn
    from trade_facts f
    where (p_from is null or f.trade_date >= p_from)
      and (p_to   is null or f.trade_date <= p_to)
      and (p_account is null or f.account_id = p_account)
  ),
  days as (select trade_date, sum(result_pct) s from t group by trade_date),
  runs as (
    select result, count(*)::int len
    from (select result, rn - row_number() over (partition by result order by rn) g from t) x
    group by result, g
  ),
  eq as (select rn, sum(result_pct) over (order by rn) cum from t),
  pk as (select cum, greatest(0, max(cum) over (order by rn)) peak from eq),
  agg as (
    select count(*)::int n,
           count(*) filter (where result = 'win')::int w,
           count(*) filter (where result = 'loss')::int l,
           count(*) filter (where result = 'breakeven')::int b,
           coalesce(sum(result_pct), 0) net,
           coalesce(sum(result_pct) filter (where result_pct > 0), 0) gw,
           coalesce(-sum(result_pct) filter (where result_pct < 0), 0) gl,
           avg(result_pct) filter (where result = 'win')  aw,
           avg(result_pct) filter (where result = 'loss') al,
           max(result_pct) bt, min(result_pct) wt,
           -- Excel rule: win rate x avg win + loss rate x avg loss, so breakeven trades add nothing
           coalesce(sum(result_pct) filter (where result in ('win', 'loss')), 0) / nullif(count(*), 0) ex
    from t
  )
  select agg.n, agg.w, agg.l, agg.b,
         agg.w::numeric / nullif(agg.n, 0),
         (select count(*) filter (where s > 0)::numeric / nullif(count(*), 0) from days),
         agg.ex,
         agg.gw / nullif(agg.gl, 0),
         agg.net, agg.aw, agg.al, agg.bt, agg.wt,
         coalesce((select max(len) from runs where result = 'win'), 0),
         coalesce((select max(len) from runs where result = 'loss'), 0),
         (select count(*)::int from days),
         coalesce((select max(peak - cum) from pk), 0),
         (select session_name from t where session_name is not null
            group by session_name order by avg(result_pct) desc, count(*) desc limit 1)
  from agg;
$$;

create or replace function public.breakdown(
  p_dim text, p_from date default null, p_to date default null, p_account uuid default null)
returns table (label text, trades int, wins int, win_rate numeric, net_pct numeric, avg_pct numeric,
               gross_win numeric, gross_loss numeric, profit_factor numeric, best numeric, worst numeric)
language plpgsql stable security invoker set search_path = public as $$
begin
  if p_dim not in ('session','setup','emotion','symbol','direction','weekday') then
    raise exception 'unknown dimension %', p_dim;
  end if;
  return query
  select coalesce(case p_dim when 'session' then f.session_name when 'setup' then f.setup_name
                             when 'emotion' then f.emotion_name when 'symbol' then f.symbol
                             when 'direction' then f.direction::text when 'weekday' then f.weekday end, '(none)') as label,
         count(*)::int,
         (count(*) filter (where f.result = 'win'))::int,
         (count(*) filter (where f.result = 'win'))::numeric / count(*),
         sum(f.result_pct),
         avg(f.result_pct),
         coalesce(sum(f.result_pct) filter (where f.result_pct > 0), 0),
         coalesce(-sum(f.result_pct) filter (where f.result_pct < 0), 0),
         coalesce(sum(f.result_pct) filter (where f.result_pct > 0), 0)
           / nullif(-sum(f.result_pct) filter (where f.result_pct < 0), 0),
         max(f.result_pct), min(f.result_pct)
  from trade_facts f
  where (p_from is null or f.trade_date >= p_from)
    and (p_to   is null or f.trade_date <= p_to)
    and (p_account is null or f.account_id = p_account)
  group by 1
  order by sum(f.result_pct) desc;
end $$;

create or replace function public.equity_curve(
  p_from date default null, p_to date default null, p_account uuid default null)
returns table (n int, trade_date date, symbol text, result_pct numeric, cum_pct numeric, peak_pct numeric, drawdown_pct numeric)
language sql stable security invoker set search_path = public as $$
  with t as (
    select f.trade_date, f.symbol, f.result_pct,
           row_number() over (order by f.trade_date, f.trade_time nulls first, f.created_at, f.id) rn
    from trade_facts f
    where (p_from is null or f.trade_date >= p_from)
      and (p_to   is null or f.trade_date <= p_to)
      and (p_account is null or f.account_id = p_account)
  ),
  eq as (select *, sum(result_pct) over (order by rn) cum from t)
  select rn::int, trade_date, symbol, result_pct, cum,
         greatest(0, max(cum) over (order by rn)) as peak,
         greatest(0, max(cum) over (order by rn)) - cum as dd
  from eq order by rn;
$$;

create or replace function public.period_totals(
  p_grain text, p_from date default null, p_to date default null, p_account uuid default null)
returns table (period_start date, trades int, wins int, net_pct numeric)
language plpgsql stable security invoker set search_path = public as $$
begin
  if p_grain not in ('day','week','month') then raise exception 'unknown grain %', p_grain; end if;
  return query
  select date_trunc(p_grain, f.trade_date)::date, count(*)::int,
         (count(*) filter (where f.result = 'win'))::int, sum(f.result_pct)
  from trade_facts f
  where (p_from is null or f.trade_date >= p_from)
    and (p_to   is null or f.trade_date <= p_to)
    and (p_account is null or f.account_id = p_account)
  group by 1 order by 1;
end $$;

revoke execute on function public.dashboard_kpis(date, date, uuid) from public, anon;
revoke execute on function public.breakdown(text, date, date, uuid) from public, anon;
revoke execute on function public.equity_curve(date, date, uuid)    from public, anon;
revoke execute on function public.period_totals(text, date, date, uuid) from public, anon;
grant  execute on function public.dashboard_kpis(date, date, uuid) to authenticated;
grant  execute on function public.breakdown(text, date, date, uuid) to authenticated;
grant  execute on function public.equity_curve(date, date, uuid)    to authenticated;
grant  execute on function public.period_totals(text, date, date, uuid) to authenticated;

create or replace function public.ping() returns int language sql stable as $$ select 1 $$;
grant execute on function public.ping() to anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('screenshots', 'screenshots', false, 5242880, array['image/webp','image/jpeg','image/png'])
on conflict (id) do nothing;

drop policy if exists "screenshots_own" on storage.objects;
create policy "screenshots_own" on storage.objects for all to authenticated
  using      (bucket_id = 'screenshots' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'screenshots' and (storage.foldername(name))[1] = (select auth.uid())::text);

select public.seed_user_defaults(id) from auth.users;
