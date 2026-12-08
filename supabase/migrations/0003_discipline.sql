-- Phase 4: tags, tilt-warning limits, pre-trade checklist and reviews.
-- Run after 0001 and 0002. Safe to run twice.

-- Tags: free labels on a trade (Zod limits each to 1-30 characters).
alter table public.trades add column if not exists tags text[] not null default '{}';
alter table public.trades drop constraint if exists trades_tags_check;
alter table public.trades add constraint trades_tags_check
  check (cardinality(tags) <= 20 and length(array_to_string(tags, ',')) <= 650);

-- Tilt warnings (advisory only). 0 turns a rule off.
alter table public.profiles add column if not exists tilt_loss_streak smallint not null default 2;
alter table public.profiles add column if not exists tilt_daily_trades smallint not null default 3;
alter table public.profiles drop constraint if exists profiles_tilt_check;
alter table public.profiles add constraint profiles_tilt_check
  check (tilt_loss_streak between 0 and 20 and tilt_daily_trades between 0 and 50);

-- Pre-trade checklist items, managed like the other label lists.
create table if not exists public.checklist_items (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name        text not null check (length(btrim(name)) between 1 and 120),
  sort_order  int  not null default 0,
  archived_at timestamptz,
  unique (user_id, name)
);

-- Weekly and monthly reviews: a reflection and action items for one period.
create table if not exists public.reviews (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  period       text not null check (period in ('week', 'month')),
  period_start date not null,
  reflection   text not null default '' check (length(reflection) <= 8000),
  actions      jsonb not null default '[]' check (jsonb_typeof(actions) = 'array' and jsonb_array_length(actions) <= 50),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (user_id, period, period_start)
);

drop trigger if exists reviews_touch on public.reviews;
create trigger reviews_touch before update on public.reviews
for each row execute function public.touch_updated_at();

alter table public.checklist_items enable row level security;
alter table public.reviews enable row level security;
do $$
declare t text;
begin
  foreach t in array array['checklist_items','reviews'] loop
    execute format('drop policy if exists own_rows on public.%I', t);
    execute format($p$create policy own_rows on public.%I for all to authenticated
                      using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))$p$, t);
  end loop;
end $$;
revoke all on public.checklist_items, public.reviews from anon;
