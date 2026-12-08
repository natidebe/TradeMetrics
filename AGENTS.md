## Mission

You are the sole engineer building **TradeMetrics**, a personal trading journal delivered as an installable, mobile-first PWA. It replaces an Excel workbook (sheets: Dashboard, Trade Log, Settings, Data). The user logs trades from a phone right after closing them, reviews performance on a dashboard, and must be able to log a trade in under 20 seconds, including with no internet signal.

It is a journal and analytics tool only. It does not place trades, connect to brokers (yet), or give trading signals.

**Non-negotiable rules**

1. **Correctness before features.** Every number must match the definitions and test fixtures in Section 4. If code and a fixture disagree, the code is wrong.
2. **Raw facts only.** Store date, symbol, direction, result in percent and labels. Derive Win/Loss, week, month, streaks, cumulative return and drawdown.
3. **The database is the source of truth.** The phone holds a cache and an outbox. Never design it so the phone holds the only copy.
4. **Security lives in the database.** Row Level Security on every table, private storage, no service-role key in the app.
5. **One calculation engine.** All metrics come from one pure TypeScript module (`src/core/calc`). No metric is computed anywhere else, in components or in SQL used by the UI. The one exception is the Phase 1 dashboard tiles, which may use the SQL function \`dashboard\_kpis\` until Phase 2 replaces them.
6. **Stay in scope.** Build only what the current phase lists. Do not add features, libraries or pages that are not in this document. Suggest them at the end of a phase instead.
7. **Sessions persist.** The user signs in once with email and password and stays signed in for months.
8. **Never invent data.** No fake numbers, placeholder charts or lorem ipsum in shipped screens. Empty states must say what to do next.

## 1. Stack and repository layout

| Layer | Use | Notes |
| --- | --- | --- |
| Framework | Next.js 15 App Router, TypeScript strict | Server components for reads, server actions for writes |
| Styling | Tailwind CSS 4 | Mobile-first, light and dark via `prefers-color-scheme` |
| Backend | Supabase (Postgres, Auth, Storage) with `@supabase/ssr` and `@supabase/supabase-js` | Free plan |
| Validation | Zod | One schema per form, action and import row |
| Charts | Recharts | Phase 2 |
| Local data | Dexie (IndexedDB) | Phase 3 |
| PWA | Web manifest; hand-written service worker in Phase 1; Serwist in Phase 3 |  |
| Excel import | `read-excel-file`, run in the browser |  |
| Tests | Vitest (unit), Playwright (end to end, Phase 5) |  |
| Hosting | Vercel Hobby with one daily Vercel Cron |  |

Do not add UI component libraries, state-management libraries or ORMs. Plain React state, URL search params and server actions are enough.

**Repository layout**

```text
supabase/migrations/0001_init.sql     Section 3, verbatim
src/
  app/
    (auth)/login/                     page + server actions (sign in, sign out)
    (app)/layout.tsx                  nav, add-trade button, sync status
    (app)/page.tsx                    Dashboard
    (app)/trades/ , new/ , [id]/      log, quick-add, edit
    (app)/analytics/                  breakdown tables
    (app)/review/                     weekly and monthly reviews (Phase 4)
    (app)/settings/                   lookups, data export, sign out
    (app)/import/                     Excel import
    api/keepalive/route.ts            calls the public ping() function
    api/export/route.ts               full JSON export
    manifest.ts   offline/page.tsx
  core/
    calc.ts  calc.test.ts  fixtures.ts   the one calculation engine (Section 4)
  lib/
    supabase/{client,server}.ts   middleware.ts   schemas.ts   excel.ts   format.ts   types.ts
    db.ts  sync.ts  images.ts            Dexie, sync engine, image compression (Phase 3)
  components/                         TradeForm, Kpi, Calendar, charts, Nav, ImportForm ...
public/sw.js  public/icons/*          192, 512, maskable-512, apple-touch-icon
vercel.json                           {"crons":[{"path":"/api/keepalive","schedule":"17 6 * * *"}]}
.env.example   README.md   AGENTS.md
```

**Environment variables.** Only `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` (the anon or publishable key). The `service_role` key must never appear in the code, in `NEXT_PUBLIC_` variables or in the repository.

**Scripts.** `dev`, `build`, `start`, `lint` (`tsc --noEmit`), `test` (`vitest run`).

## 2. Product requirements

**Global behavior**

- Mobile first. Bottom tab bar on phones (Dashboard, Trades, Analytics, Settings), side rail from tablet width, a floating Add button on every screen. Tap targets at least 44 px. Respect safe-area insets.
- Light and dark themes follow the system setting. Text contrast meets WCAG AA. Every input has a visible label. Charts have a text summary or table alternative.


- Percentages show a sign and two decimals (`+0.60%`, `-1.10%`). Positive green, negative red, zero grey, never color alone (the sign is always shown).
- No `alert`, `confirm` or `prompt` dialogs. Destructive actions use an inline two-step button.
- Every list and chart has an empty state that says what to do next. Every async action shows pending, success and error states.

**Add and edit trade** (target: under 20 seconds)

| Field | Rule |
| --- | --- |
| Date | Defaults to today in the device time zone |
| Symbol | Required. Stored upper case, trimmed, 1 to 20 characters. Suggestions from past symbols. Remember the last used symbol. |
| Direction | Long or Short, two large toggle buttons |
| Result (%) | Required number, `-100` to `1000`, up to 3 decimals, numeric keyboard on phones. Meaning: percent of account, so `0.6` is +0.6%. |
| Session, Setup, Emotion | Optional dropdowns fed by the user's lists. Session remembers the last used value. |
| Followed the plan? | Yes, No or not rated |
| Note | Optional, up to 4000 characters, plain text |
| Screenshots | Before and after, optional (Phase 3) |

Show the derived result (Win, Loss, Breakeven) live as the user types the result. Editing and deleting are available from the trade detail. Deleting sets `deleted_at`; there is a 10 second Undo.

**Trades list.** Newest first, 50 per page. Filters: symbol text, date range, session, setup, emotion, direction, result. Filter state lives in the URL. Each row shows date, symbol, direction, labels and the signed result.

**Dashboard.** All numbers come from `src/core/calc` for the selected period.

- Period selector: a month (previous and next arrows), a year, or All-time. Default is the most recent month that has trades. Stored in the URL (`?p=2026-08`, `?p=2026`, `?p=all`).
- Tiles: total trades, win % by trade, win % by day, net, expectancy, profit factor, average win, average loss, max drawdown, longest win streak, longest loss streak, best session, days traded.
- Equity and drawdown chart with a toggle between additive and compounded returns (default additive).
- Calendar for the selected month, Monday first. Each day shows net % and trade count; a weekly total column; weekend days are shown only if they hold a trade. Tapping a day opens the Trades list filtered to that day.
- Weekly bars when a month is selected, monthly bars for a year or All-time. Session table. Last 5 trades.

**Analytics.** One table per dimension: session, setup, emotion, symbol, direction, weekday and plan followed. Columns: trades, win %, net, average, profit factor, best, worst. Rows with fewer than 10 trades show a "small sample" badge. State clearly that these are descriptive statistics and do not prove cause. Tapping a row opens the Trades list with that filter.

**Settings.** Manage setups, emotions and sessions (add, rename, reorder, archive; archived items stay on old trades). Win/Loss threshold (default 0.2). Export everything. Import from Excel. Sign out.

**Excel import.** Reads the `Trade Log` sheet in the browser. Finds the header row (first cell `Date`). Maps Date, Symbol, Session, Setup, Direction, Emotion, `R (%)` and Note. Converts `R (%)` by multiplying by 100 and rounding to 3 decimals (0.006 becomes 0.6). Ignores Day, Result, Week, Month, streaks, Cum R%, Peak, Drawdown and Screenshot links. Skips blank rows, and reports incomplete rows. Creates unknown session, setup or emotion names. Shows a preview, then imports. Skips duplicates that match on date, symbol, direction and result, so it is safe to run twice. The sample workbook has 11 trades with a net of +1.5%.

## 3. Database migration

Save this exactly as `supabase/migrations/0001_init.sql`. It was run on PostgreSQL 16 with stubbed Supabase roles: it can be run twice, row isolation between users holds, cross-user references are rejected, a retried upsert does not duplicate, and the August 2026 figures equal the Excel dashboard. Do not change table or column names; the rest of this document depends on them. The analytics functions are kept as an independent cross-check only. The app's UI must not call them (rule 5).

```sql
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
```

Image paths: `<user_id>/<trade_id>/before.webp` and `after.webp`.

## 4. Calculations and test fixtures

All metrics live in `src/core/calc.ts`: pure functions, no React, no network, so the same code runs on the server and on locally cached trades. Write `src/core/fixtures.ts` and `src/core/calc.test.ts` before the UI uses the engine, and keep the tests green.

**Rules**

- Work in integer thousandths of a percent internally (`Math.round(x * 1000)`) and convert back at the end, so `0.1 + 0.2` never drifts.
- Order trades by date, then time (nulls first), then `created_at`, then `id`.
- Outcome: win if result > +threshold, loss if result < -threshold, otherwise breakeven. The threshold is `0.2` by default; exactly `+0.2` and `-0.2` are breakeven.
- Undefined ratios (profit factor with no losses, averages with no trades) return `null`, never 0 or infinity. The UI shows a dash.
- Dates are `YYYY-MM-DD` strings handled in UTC, so a day never shifts with the time zone. Weeks start on Monday.

**Definitions**

| Metric | Definition |
| --- | --- |
| Win % by trade | wins / all trades |
| Win % by day | days whose summed result is above 0 / days traded |
| Expectancy | (sum of winning results + sum of losing results) / all trades. Breakeven trades add nothing. |
| Profit factor | sum of all positive results / absolute sum of all negative results (breakeven trades above 0 count in the numerator) |
| Net | sum of results |
| Average win, average loss | average of results classed as win, as loss |
| Max drawdown | largest fall from the highest point so far, starting from 0 |
| Streaks | longest run of consecutive wins, of consecutive losses; a breakeven ends both |
| Best session | highest average result; ties broken by more trades |
| Equity, additive | running sum of results (default, matches the workbook) |
| Equity, compounded | product of (1 + result / 100) minus 1, times 100. Drawdown is the percent fall from peak equity. |

**Engine API**

```ts
type Trade = { id; date; time; created; symbol; direction: 'long'|'short'; pct: number;
               session: string|null; setup: string|null; emotion: string|null; plan: boolean|null };
outcome(pct, threshold = 0.2): 'win'|'loss'|'breakeven'
kpis(trades, threshold?, mode?): Kpis        // trades, wins, losses, breakevens, winRate, dayWinRate, expectancy,
                                             // profitFactor, net, avgWin, avgLoss, payoff, best, worst,
                                             // maxWinStreak, maxLossStreak, daysTraded, maxDrawdown, bestSession
equity(trades, mode): { n, date, symbol, pct, cum, peak, drawdown }[]
periodTotals(trades, 'day'|'week'|'month'): { start, trades, wins, net }[]
calendarMonth(trades, year, month): weeks[] of 7 days, each { date, inMonth, trades, net }, plus week totals
breakdown(trades, dim, threshold?): rows { label, trades, wins, winRate, net, avg, grossWin, grossLoss, profitFactor, best, worst }
  // dim: session | setup | emotion | symbol | direction | weekday | plan
inRange(trades, from?, to?)   sortTrades   monthsWithTrades
```

**Fixture: the 11 trades in the workbook** (result in percent points)

| # | Date | Symbol | Session | Setup | Direction | Emotion | Result |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 2026-07-27 | GBPJPY | London | BOS | long | Confident | 0.6 |
| 2 | 2026-07-29 | AUDUSD | Asian | IFVG | short | FOMO | -0.7 |
| 3 | 2026-07-30 | EURUSD | London | Order Block | long | Calm | 0.3 |
| 4 | 2026-08-03 | EURUSD | London | FVG | long | Focused | 0.8 |
| 5 | 2026-08-04 | GBPUSD | New York | Liquidity Sweep | short | Hesitant | -0.5 |
| 6 | 2026-08-05 | USDJPY | Asian | 5m MSS | long | Bored | 0.1 |
| 7 | 2026-08-06 | XAUUSD | London/NY Overlap | Displacement | short | Calm | 1.4 |
| 8 | 2026-08-10 | EURUSD | London | FVG | short | Confident | 0.5 |
| 9 | 2026-08-11 | NAS100 | New York | Breaker Block | long | Revenge | -1.1 |
| 10 | 2026-08-12 | GBPJPY | London | BOS | long | Focused | 0.4 |
| 11 | 2026-08-13 | XAUUSD | Asian | CHoCH | short | Overconfident | -0.3 |

**Expected values** (tests must assert these)

| Metric | All 11 trades | August 2026 only (8 trades) |
| --- | --- | --- |
| Wins / losses / breakeven | 6 / 4 / 1 | 4 / 3 / 1 |
| Win % by trade | 6/11 = 54.55% | 50% |
| Win % by day | 7/11 = 63.64% | 62.5% |
| Net | +1.5 | +1.3 |
| Expectancy | 1.4/11 = 0.12727 | 0.15 |
| Profit factor | 4.1/2.6 = 1.57692 | 3.2/1.9 = 1.68421 |
| Average win / average loss | +0.66667 / -0.65 | +0.775 / -0.63333 |
| Best / worst | +1.4 / -1.1 | +1.4 / -1.1 |
| Longest win / loss streak | 2 / 1 | 2 / 1 |
| Days traded | 11 | 8 |
| Max drawdown (additive) | 1.1 | 1.1 |
| Best session | London/NY Overlap | London/NY Overlap |

**More expected values (all 11 trades)**

- Additive cumulative by trade: 0.6, -0.1, 0.2, 1.0, 0.5, 0.6, 2.0, 2.5, 1.4, 1.8, 1.5. Drawdown by trade: 0, 0.7, 0.4, 0, 0.5, 0.4, 0, 0, 1.1, 0.7, 1.0.
- Compounded final return is between 1.49 and 1.52 and not equal to 1.5.
- Weekly totals (week start, trades, net): 2026-07-27 3 +0.2; 2026-08-03 4 +1.8; 2026-08-10 4 -0.5. Monthly: Jul +0.2, Aug +1.3.
- August calendar has 6 week rows (Monday-first), 8 days with trades, the week of Aug 3 totalling +1.8, and the row totals sum to +1.3.
- Session net: London +2.6 (5 trades), London/NY Overlap +1.4 (1), Asian -0.9 (3), New York -1.6 (2).
- Emotion net: Calm +1.7 (2), Focused +1.2 (2), Confident +1.1 (2), Bored +0.1 (1), Overconfident -0.3, Hesitant -0.5, FOMO -0.7, Revenge -1.1.
- Direction net: Long +1.1 (6 trades), Short +0.4 (5). Weekday net: Mon +1.9 (3), Tue -1.6 (2), Wed -0.2 (3), Thu +1.4 (3).
- Also test: empty input returns zero trades and null ratios; the +/-0.2 boundary; float noise (`0.1 + 0.1` is breakeven).

## 5. Security, login, PWA and offline sync

**Login and sessions**

- Email + password through Supabase Auth with `@supabase/ssr`. The session lives in HTTP-only cookies with a long lifetime, so the user stays signed in across restarts and weeks of not opening the app. Do not enable session time-boxing or an inactivity timeout.
- `src/middleware.ts` runs on every request except static assets: it creates a server client, calls `supabase.auth.getUser()` (never trust `getSession()` on the server), lets Supabase refresh cookies, redirects signed-out users to `/login`, and redirects signed-in users away from `/login`. Public paths: `/login`, `/offline`, `/api/keepalive`, `/manifest.webmanifest`, `/sw.js`. If Supabase is unreachable the middleware treats the user as signed out instead of crashing.
- There is no sign-up form. The user is created in the Supabase dashboard and public sign-ups are turned off.
- Server code creates one Supabase client per request from cookies. The browser creates one client per tab.

**Security**

- Every table has RLS with a single `for all to authenticated` policy on `user_id = (select auth.uid())`. `anon` has no table access. Verify with a test that a second user sees zero rows and cannot attach their trade to the first user's setup.
- The `service_role` key is never used. Private storage bucket with signed URLs (1 hour). Images validated by type and size (5 MB) before upload.
- Validate every server action input with Zod. Render notes as text, never as HTML. Send the headers `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` and `Referrer-Policy: strict-origin-when-cross-origin`.
- Sign-out must warn when the outbox holds unsynced trades (Phase 3).

**PWA**

- `manifest.ts`: name TradeMetrics, `display: standalone`, `start_url: /`, theme `#059669`, icons 192, 512 and maskable 512, shortcut "Add trade" to `/trades/new`. Provide an apple-touch-icon (180).
- Service worker caches static build assets and icons (cache first). Pages are network first with an `/offline` fallback and are never cached in Phase 1 (they hold private data). Phase 3 replaces it with Serwist.
- The app works installed on iPhone (Share, Add to Home Screen) and Android. Because the installed iOS app has separate storage from Safari, the user signs in once inside the installed app.

**Offline and sync (Phase 3)**

- Dexie database `trademetrics` with stores `trades` (with `sync`: synced, pending, failed), `outbox`, `blobs`, `lookups`, `meta`.
- Write path: validate with Zod, create the trade with `crypto.randomUUID()`, write the trade and an outbox operation in one transaction, show it immediately, then push.
- The sync engine runs on app open, `online`, tab visible and after each save. Each operation is an upsert on `id`, so retries never duplicate. Retry with backoff (5 s, 30 s, 5 min). Validation errors mark the trade `failed` and show a banner with the reason.
- Sync is one way (device to cloud) plus a pull of rows with `updated_at` greater than the stored cursor, deletions included (`deleted_at`). A trade with a pending local change is never overwritten by a pull. Conflicts are last write wins by server `updated_at`. Two-way conflict screens are out of scope until a second device is used.
- Screenshots: compress to a maximum of 1600 px and WebP in the browser, store the blob locally, upload after the trade row exists, then set `before_path` or `after_path`. Show thumbnails and signed URLs. A missing image shows a placeholder, never an error screen.
- The UI always shows sync state: Synced (last time), Syncing, Offline with N pending, Failed with a retry button.

## 6. Phases and acceptance gates

Build one phase at a time. At the end of each phase run `npm run lint`, `npm test` and `npm run build`, report what you did against the gate, list anything you could not verify, and stop.

**Phase 1: Foundation.** Next.js project and Tailwind; migration from Section 3 (run by the user); email + password login with middleware; trade add, edit and soft delete with Undo; Trades list with symbol filter and paging; Settings to add and archive setups, emotions and sessions; Excel import (Section 2); a basic dashboard of KPI tiles and the last 5 trades; JSON export at `/api/export`; `/api/keepalive` and `vercel.json` cron; installable PWA (manifest, icons, service worker, offline page); README with setup steps.

- Gate: unauthenticated requests redirect to `/login`; after sign-in the session survives closing and reopening the browser; importing the sample workbook creates 11 trades with net +1.5% and importing again adds none; the app builds and is installable (manifest valid, 192 and 512 icons); a second user cannot read the first user's trades (documented SQL check).

**Phase 2: Dashboard and calculation engine.** `src/core/calc.ts`, fixtures and tests from Section 4, all green. Move every number in the UI onto the engine. Period selector in the URL, calendar, equity and drawdown chart with additive or compounded toggle, weekly and monthly bars, session table, Analytics page with all seven breakdowns and "small sample" badges, drill-down links to a filtered Trades list. Add the full filter set to the Trades list.

- Gate: August 2026 and All-time KPIs equal the Expected values table; the calendar and weekly totals match; no component or page computes a metric itself (search the code); charts have text alternatives and work in dark mode at 360 px width.

**Phase 3: Offline entry and screenshots.** Dexie cache and outbox, one-way sync with idempotent upserts and backoff, Serwist service worker with app-shell precache, cached reads for Trades and Dashboard, sync status UI, image compression and upload, sign-out warning.

- Gate: in airplane mode a trade can be added and the dashboard still opens from cache; reconnecting syncs it once; forcing a failed response and retrying never creates a duplicate; a screenshot added offline uploads after reconnection; clearing local storage and reloading restores everything from the cloud.

**Phase 4: Discipline and review.** Plan-followed rating in the form and Analytics, process versus outcome view (followed plan or not against win or loss), tags, weekly and monthly review pages with free-text reflections and action items, a pre-trade checklist the user can edit, local tilt warnings (for example two losses in a row, or a third trade in a day, with thresholds in Settings, advisory only), ZIP export containing JSON, CSV and screenshots.

- Gate: every warning rule has a unit test; reviews persist and sync; the ZIP export can be re-imported into an empty project and reproduces the same KPIs.

**Phase 5: Hardening.** Playwright tests for sign-in, add trade, import, filter and offline; automated RLS cross-user test; accessibility pass (keyboard, focus, contrast, reduced motion); error boundaries and friendly error pages; performance check with 5,000 generated trades (dashboard under 1 second); README and `AGENTS.md` up to date.

- Gate: all tests pass in CI, the restore-from-export test passes, no console errors on the main flows, and a Lighthouse PWA check passes.

**Out of scope until the user asks:** two-way multi-device conflict resolution, broker imports, executions and partial closes, cash movements, multiple accounts in the UI, public sign-up, subscriptions, AI features.

## 7. Working rules, setup and first instruction

**How to work**

1. Read this whole document before writing code. If something is ambiguous or contradicts itself, ask one short question and wait, rather than guessing.
2. Work in small, reviewable commits with clear messages. Never commit secrets, `.env.local` or `node_modules`.
3. Before reporting a phase done, run `npm run lint`, `npm test` and `npm run build`, and fix every error. Report the real results. Do not claim something works unless you ran it. Say plainly what you could not test (for example anything that needs a live Supabase project or a real phone).
4. Prefer the simplest code that meets the requirement. No premature abstractions, no dead code, no TODO placeholders in finished work.
5. Write tests for pure logic (calculations, Excel parsing, Zod schemas, warning rules). Do not write tests that only restate the implementation.
6. Keep the README accurate: setup, scripts, environment variables, how to deploy, how to run the tests.
7. When you deviate from this document, say so and why, in the phase report.
8. At the end of each phase, list up to three suggestions for what could come next. Do not build them.

**Definition of done for a phase**

- Every item in the phase is implemented and its gate checks pass or are reported as untested with a reason.
- Types are strict with no `any` in new code; Zod validates all external input.
- Works at 360 px width and on a desktop, in light and dark mode, keyboard operable, with loading, empty and error states.
- The README and `AGENTS.md` reflect the current state.

**Things the user does, not you** (explain them in the README)

1. Create a free Supabase project at supabase.com.
2. Open the SQL editor and run `supabase/migrations/0001_init.sql`. It is safe to run twice.
3. Authentication, Users, Add user: email and password, with Auto Confirm on. Then turn off "Allow new users to sign up".
4. Project Settings, API: copy the Project URL and the anon or publishable key into `.env.local` (copy `.env.example`).
5. Run `npm install` and `npm run dev`. Sign in, then import the workbook at `/import`.
6. Deploy: push to GitHub, import the repository in Vercel, add the two environment variables. On the phone, open the site, sign in, then Add to Home Screen and sign in once inside the installed app.

**First instruction**

Build **Phase 1 only**. For the Phase 1 dashboard tiles you may call the SQL function `dashboard_kpis` as a temporary source; Phase 2 replaces it with the calculation engine. Then run the checks, write the phase report (what was built, results of lint, test and build, what could not be verified, deviations, three suggestions) and stop. Use Section 8 as your module and function checklist. Do not start Phase 2 until the user replies "continue".

## 8. Module and function build plan

This is the working breakdown of what to build, module by module. Section 6 decides which phase each module belongs to; if the two ever disagree, Section 6 wins. Signatures are guidance: keep the names and the behaviour, adjust the types if the code needs it. Every function in `core/` is pure (no I/O, no Date.now, no randomness) and has tests.

### 8.1 `src/core/` (pure logic, Phase 2)

**`core/types.ts`**

- `Trade`, `Lookup`, `Outcome = 'win' | 'loss' | 'breakeven'`, `Kpis`, `PeriodTotal`, `BreakdownRow`, `CalendarDay`.

**`core/calc.ts`** (one engine, Section 4 rules)

- `toThousandths(pct: number): number` and `fromThousandths(n: number): number`: integer arithmetic so sums never drift.
- `outcome(resultPct: number): Outcome`: win above +0.2, loss below -0.2, else breakeven.
- `sortTrades(trades): Trade[]`: by date, then created order, stable.
- `inRange(trade, from?, to?): boolean`: UTC dates, inclusive.
- `kpis(trades): Kpis`: count, wins, losses, breakevens, win rate, net result, average win, average loss, expectancy, profit factor, best, worst, max drawdown. Undefined ratios return `null`, never NaN or Infinity.
- `equityCurve(trades): {date, equity, drawdown}[]`: additive by default, peak starts at 0.
- `compoundedCurve(trades)`: the optional compounded variant.
- `periodTotals(trades, 'week' | 'month')`: Monday-first weeks.
- `calendarMonth(trades, 'YYYY-MM'): CalendarDay[]`: one cell per day with total, trade count and outcome.
- `breakdown(trades, key: 'setup' | 'session' | 'emotion' | 'account' | 'direction')`: count, win rate, net, expectancy per value, with a bucket for "none".
- `streaks(trades)`: longest win and loss streaks, current streak.

**`core/schemas.ts`** (Zod, shared by forms, server actions, import and sync)

- `tradeSchema`, `tradeInputSchema` (no server fields), `lookupSchema`, `importRowSchema`, `filtersSchema`.

**`core/warnings.ts`**

- `tradeWarnings(trade): string[]`: the non-blocking warnings from Section 2 (for example an unusually large result or a future date). Warnings never block saving.

**`core/fixtures.ts` and `core/calc.test.ts`**

- The 11-trade fixture from Section 4 and tests asserting every expected value, plus edge cases: empty list, all wins, all losses, one trade, exact +0.2 and -0.2 boundaries, week boundaries across month ends.

### 8.2 `src/lib/` (I/O and helpers)

**`lib/supabase/`**

- `client.ts`: `createBrowserClient()`.
- `server.ts`: `createServerClient()` using HTTP-only cookies.
- `middleware.ts` helper: `updateSession(request)`, which calls `getUser()` (never `getSession()` on the server), refreshes cookies, redirects unauthenticated requests to `/login`.

**`lib/data.ts`** (server-side queries; every function returns validated data)

- `listTrades(filters)`, `getTrade(id)`, `createTrade(input)`, `updateTrade(id, input)`, `softDeleteTrade(id)`.
- `listLookups(kind)`, `upsertLookup(kind, input)`, `archiveLookup(kind, id)`.
- `getProfile()`, `updateProfile(input)`.
- `dashboardKpisSql()`: wraps the `dashboard_kpis` RPC; used only as a Phase 1 source and as a cross-check test against `core/calc`.

**`lib/excel.ts`** (browser-side import)

- `parseWorkbook(file: File)`: reads the "Trade Log" sheet with read-excel-file.
- `mapRow(row)`: Excel column to field, percent value times 100, date to ISO.
- `toImportRows(rows)`: validates with `importRowSchema`, returns `{valid, errors}` with row numbers.
- `dedupeKey(row)`: date + account + setup + result, so a second import does not duplicate trades.

**`lib/export.ts`**

- `buildJsonExport(userId)` and `buildCsvExport(userId)`: full data, including archived lookups, excluding soft-deleted trades unless asked.

**`lib/format.ts`**

- `formatPct`, `formatSignedPct`, `formatDate`, `formatWeekLabel`, `formatProfitFactor` (shows "n/a" for null).

**`lib/images.ts`** (Phase 4)

- `compressImage(file): Promise<Blob>`: resize to a long edge of about 1600 px, WebP, target around 200 KB.
- `uploadScreenshot(tradeId, blob)`, `signedScreenshotUrl(path)`, `deleteScreenshot(path)`: path is `<user_id>/<trade_id>/<uuid>.webp`.

**`lib/offline/`** (Phase 3)

- `db.ts`: Dexie schema with stores `trades`, `lookups`, `outbox`, `meta` (sync cursor).
- `repo.ts`: `localListTrades`, `localSaveTrade`, `localDeleteTrade`; every write also calls `enqueue`.
- `outbox.ts`: `enqueue(op)`, `flush()` (idempotent upserts, exponential backoff, stop on auth error), `pendingCount()`.
- `sync.ts`: `pull()` (rows with `updated_at` after the cursor, soft deletes included), `push()` (flush the outbox), `syncNow()`, `startAutoSync()` (on load, on regain of connectivity, on visibility change).
- `useOnline.ts` and `useSyncStatus.ts`: hooks for the UI.
- Rule: `core/calc` always receives the local trade list, so the numbers are identical online and offline.

### 8.3 `src/app/` (routes and actions)

| Route | Phase | Purpose | Server actions or handlers |
| --- | --- | --- | --- |
| `/login` | 1 | email + password, persistent session | `signIn`, `signOut` |
| `/` (dashboard) | 1, rebuilt in 2 | KPI tiles, equity curve, recent trades | none (reads) |
| `/trades` | 1 | list with filters and pagination | none |
| `/trades/new`, `/trades/[id]` | 1 | create, edit, soft delete | `createTradeAction`, `updateTradeAction`, `deleteTradeAction` |
| `/analytics` | 2 | breakdown tables and charts, period totals, streaks | none |
| `/calendar` | 2 | month grid of daily results | none |
| `/settings` | 1 | accounts, setups, sessions, emotions, profile | `saveLookupAction`, `archiveLookupAction`, `saveProfileAction` |
| `/import` | 1 | upload the workbook, preview, confirm | `importTradesAction` |
| `/api/export` | 1 | JSON and CSV download | GET handler |
| `/api/keepalive` | 1 | daily cron, calls `ping()` | GET handler, protected by the cron secret |
| `/offline` | 1, extended in 3 | fallback page | none |
| `manifest.ts`, `sw.js` | 1, rebuilt in 3 | PWA manifest and service worker | none |

### 8.4 `src/components/`

- Layout: `Nav` (bottom bar on mobile, side bar on desktop), `SyncStatus` (Phase 3), `ThemeToggle`.
- Data display: `Kpi`, `KpiGrid`, `TradeRow`, `TradeTable`, `EmptyState`, `ErrorState`, `Skeleton`.
- Charts (Phase 2): `EquityChart`, `DrawdownChart`, `PeriodBars`, `BreakdownChart`, `CalendarGrid`.
- Forms: `TradeForm`, `LookupSelect`, `FiltersBar`, `ImportForm` (file, preview table, error list), `ScreenshotUploader` (Phase 4).
- Each component handles loading, empty and error states and works at 360 px.

### 8.5 Build order inside each phase

**Phase 1:** 1) project setup, config, security headers; 2) migration and Supabase clients, middleware, login; 3) `core/schemas` and `lib/format`; 4) `lib/data` and the lookups in settings; 5) trade list and form; 6) Excel import with preview; 7) dashboard using `dashboard_kpis`; 8) export, keep-alive, manifest, icons, minimal service worker and offline page; 9) README and `AGENTS.md`.

**Phase 2:** 1) `core/types`, `core/calc` and the fixture tests first; 2) swap the dashboard to the engine and add a test that compares it with `dashboard_kpis`; 3) charts; 4) analytics and calendar pages; 5) filters shared by every page.

**Phase 3:** 1) Dexie schema and `repo`; 2) switch reads and writes to the local store; 3) `outbox` and `sync`; 4) Serwist caching and offline navigation; 5) `SyncStatus`; 6) tests for the outbox (retry, idempotency, soft delete).

**Phase 4:** screenshots (`lib/images`, `ScreenshotUploader`), the compounded-return option, export polish.

**Phase 5:** Playwright end-to-end tests for login, add trade, import, offline add then sync, and export; accessibility pass; performance and bundle check; final README.

## Phase 1 implementation notes

The importer uses the confirmed Section 2 duplicate key (date, symbol, direction and result). Apply both SQL migrations in order. The initial migration remains the verbatim Section 3 schema. The second implements atomic imports and restricts the internal seed function. The SQL acceptance check lives in supabase/tests/phase1.sql. See README.md for setup, verification and deployment.

## Phase 2 implementation notes

All metrics come from `src/core/calc.ts` (types in `src/core/types.ts`, fixture in `src/core/fixtures.ts`). Pages load trades with `engineTrades()` from `src/lib/data.ts` and pass them to the engine; the UI no longer calls `dashboard_kpis`. `supabase/tests/phase2.sql` cross-checks that function against the same fixture values. The compounded final return for the fixture is 1.48341%: the definition in Section 4 gives this value, so the test pins it instead of the "between 1.49 and 1.52" range. Breakdown rows carry a `key` (raw filter value) besides the display `label`. Filters for the trades list are parsed with `parseFilters` in `src/lib/schemas.ts`; `(none)` in a filter URL means the label is not set.

## Phase 3 implementation notes

- **Device data:** screens are client components that read the device database through `useJournal()` in `src/lib/offline/hooks.ts`. Pages under `src/app/(app)` are thin shells.
- **Local writes:** `src/lib/offline/repo.ts`.
- **Sync engine:** `src/lib/offline/sync.ts`, with an injectable transport so it can be tested.
- **Server routes:** `src/app/api/sync` and `src/app/api/screenshots`. Sync goes through them, not the browser Supabase client, because auth cookies are HTTP-only (Section 5).
- **Trades list filters** run on the device with `filterTrades` (`src/lib/filters.ts`), which uses the engine's `outcome()` and `weekday()`.
- **Service worker:** `src/app/sw.ts`, built to `public/sw.js`, which is not committed.
- **Edit page offline:** it reads the trade id from the address bar, so one cached shell opens offline for any trade.
- **Visual design:** follows `TradeMetrics UI.pdf`. Tokens are in `src/app/globals.css`.
- **Settings:** now also renames and restores labels and edits the win/loss threshold.
- **Theme:** light is the default (the user's choice, replacing Section 2's follow-the-system rule). Settings, Appearance offers Light, Dark or System; it is stored in `localStorage` and applied before first paint by `themeScript` in `src/lib/theme.ts`.

## Phase 4 implementation notes

- **Migration:** `supabase/migrations/0003_discipline.sql` adds `trades.tags`, the `tilt_*` columns on `profiles`, and the `checklist_items` and `reviews` tables. Every table keeps the one `own_rows` RLS policy.
- **Engine:**
  - `Trade.tags`, a `tag` breakdown dimension (a trade counts under each of its tags) and `processOutcome()` are in `src/core/calc.ts`.
  - The warning rules are in `src/core/warnings.ts`, which takes today's date as an argument. Tilt warnings apply only when adding a trade; the future-date and large-result checks also apply when editing. They are advisory and never block saving.
- **Reviews:**
  - Stored in the Dexie `reviews` store (schema version 2) and pushed through the outbox as `kind: "review"` to `POST /api/reviews`, an upsert on id.
  - `GET /api/sync` returns all reviews every time, since there are few, plus the tilt limits.
  - A period has at most one review.
- **Checklist items:** a fourth label list (`kind: "checklist"`, table `checklist_items`). Ticks on Add trade are a prompt only and are not stored.
- **Reordering:** up and down buttons call `reorderLookups`, which rewrites `sort_order`. New labels go to the end of their list.
- **ZIP backup:**
  - Built and read in the browser by `src/lib/backup.ts` and `src/lib/zip.ts`. The ZIP reader and writer are written by hand (no library, rule 6). The writer stores files uncompressed; the reader also handles deflate.
  - Restore runs `restoreLabels` (a server action that creates missing labels and applies the backup's settings), then `src/lib/offline/restore.ts`. Restore keeps trade ids and skips duplicates, so it is idempotent.
- **Navigation:** Review is a fifth tab. This is a deviation from the four tabs in Section 2, because reviews are a primary screen in Phase 4.

## Phase 5 implementation notes

- **Database test:** `supabase/tests/rls.test.ts` runs the migrations on PGlite (`@electric-sql/pglite`, a dev dependency) with `supabase/tests/supabase-stub.sql` standing in for the Supabase roles, `auth.uid()` and storage. It runs the phase SQL checks and the cross-user tests inside `npm test`. Keep the stub minimal; it is not a replacement for running the checks in a real test project.
- **End-to-end tests:** Playwright (`@playwright/test`, a dev dependency, config in `playwright.config.ts`) against `npm start` on port 3100. Signed-in tests skip without `E2E_EMAIL` and `E2E_PASSWORD`. `e2e/xlsx.ts` writes the sample workbook as a real .xlsx (checked through read-excel-file in `e2e/xlsx.test.ts`).
- **Performance:** `thinEquity()` in `src/core/calc.ts` reduces a long equity curve to about 400 points for drawing, keeping each bucket's high, low and deepest drawdown. The equity table renders its rows only when opened.
- **Accessibility:** a skip link, a focusable `main`, `src/app/contrast.test.ts` for the colour tokens. The light theme's `--short` is `#A85016`, slightly darker than the design's `#B4561A`, which fell short of 4.5:1 on its tint.
- **Error pages:** `src/app/not-found.tsx`, `src/app/(app)/error.tsx` (keeps the navigation), `src/app/error.tsx` and `src/app/global-error.tsx`.
- **CI:** `.github/workflows/ci.yml`.

