-- Phase 2 cross-check: dashboard_kpis must equal the values that
-- src/core/calc.test.ts asserts for the same 11 trades (AGENTS.md Section 4).
-- Run as the database owner in a test project with at least one Auth user.
-- The fixture is moved to 1990 so it cannot mix with real trades. All writes roll back.
begin;
do $$
declare uid uuid;
begin
  select id into uid from auth.users order by id limit 1;
  if uid is null then raise exception 'Create a test user before running this check'; end if;
  perform set_config('test.user', uid::text, true);
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('test.user'), true);
do $$
declare
  k record;
  sample jsonb;
begin
  select jsonb_agg(jsonb_build_object('trade_date', d, 'symbol', s, 'session', se,
    'direction', dir, 'result_pct', pct)) into sample
  from (values
    ('1990-07-27','GBPJPY','London','long',0.6), ('1990-07-29','AUDUSD','Asian','short',-0.7),
    ('1990-07-30','EURUSD','London','long',0.3), ('1990-08-03','EURUSD','London','long',0.8),
    ('1990-08-04','GBPUSD','New York','short',-0.5), ('1990-08-05','USDJPY','Asian','long',0.1),
    ('1990-08-06','XAUUSD','London/NY Overlap','short',1.4), ('1990-08-10','EURUSD','London','short',0.5),
    ('1990-08-11','NAS100','New York','long',-1.1), ('1990-08-12','GBPJPY','London','long',0.4),
    ('1990-08-13','XAUUSD','Asian','short',-0.3)) f(d, s, se, dir, pct);
  if public.import_workbook(sample) <> 11 then
    raise exception 'Fixture already present for 1990; use an empty test project';
  end if;
  update public.profiles set win_threshold_pct = 0.2;

  select * into k from public.dashboard_kpis('1990-01-01', '1990-12-31');
  if (k.total_trades, k.wins, k.losses, k.breakevens) <> (11, 6, 4, 1)
    or round(k.win_rate, 5) <> 0.54545 or round(k.day_win_rate, 5) <> 0.63636
    or k.net_pct <> 1.5 or round(k.expectancy, 5) <> 0.12727
    or round(k.profit_factor, 5) <> 1.57692 or round(k.avg_win, 5) <> 0.66667
    or k.avg_loss <> -0.65 or k.best_trade <> 1.4 or k.worst_trade <> -1.1
    or (k.max_win_streak, k.max_loss_streak, k.days_traded) <> (2, 1, 11)
    or k.max_drawdown <> 1.1 or k.best_session <> 'London/NY Overlap'
  then raise exception 'All-time mismatch: %', row_to_json(k); end if;

  select * into k from public.dashboard_kpis('1990-08-01', '1990-08-31');
  if (k.total_trades, k.wins, k.losses, k.breakevens) <> (8, 4, 3, 1)
    or k.win_rate <> 0.5 or k.day_win_rate <> 0.625 or k.net_pct <> 1.3
    or round(k.expectancy, 5) <> 0.15 or round(k.profit_factor, 5) <> 1.68421
    or k.avg_win <> 0.775 or round(k.avg_loss, 5) <> -0.63333
    or (k.max_win_streak, k.max_loss_streak, k.days_traded) <> (2, 1, 8)
    or k.max_drawdown <> 1.1 or k.best_session <> 'London/NY Overlap'
  then raise exception 'August mismatch: %', row_to_json(k); end if;
  raise notice 'dashboard_kpis matches the calculation engine fixture.';
end $$;
rollback;
