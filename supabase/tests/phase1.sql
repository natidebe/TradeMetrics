-- Run as the database owner with two existing Auth users. All writes roll back.
begin;
do $$
declare users uuid[];
begin
  select array(select id from auth.users order by id limit 2) into users;
  if cardinality(users)<2 then raise exception 'Create two test users before running this check'; end if;
  perform set_config('test.user_a',users[1]::text,true);
  perform set_config('test.user_b',users[2]::text,true);
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('test.user_a'),true);
do $$
declare
  sample jsonb;
  first_count integer;
  setup_key uuid;
  test_symbol text := 'CHECK-' || upper(left(gen_random_uuid()::text,8));
begin
  select jsonb_agg(jsonb_build_object('trade_date',d,'symbol',test_symbol,'direction','long','result_pct',pct,
    'setup','Phase 1 isolation check','session','London','emotion','Calm')) into sample
  from (values ('2026-07-27',0.6),('2026-07-29',-0.7),('2026-07-30',0.3),('2026-08-03',0.8),
    ('2026-08-04',-0.5),('2026-08-05',0.1),('2026-08-06',1.4),('2026-08-10',0.5),
    ('2026-08-11',-1.1),('2026-08-12',0.4),('2026-08-13',-0.3)) fixture(d,pct);
  first_count := public.import_workbook(sample);
  if first_count<>11 or public.import_workbook(sample)<>0 then raise exception 'Import count mismatch'; end if;
  if (select sum(result_pct) from public.trades where symbol=test_symbol) is distinct from 1.5 then
    raise exception 'Net mismatch';
  end if;
  if exists(select 1 from public.trades where symbol=test_symbol and (session_id is null or setup_id is null or emotion_id is null)) then
    raise exception 'Import lookup missing';
  end if;
  select setup_id into setup_key from public.trades where symbol=test_symbol limit 1;
  perform set_config('test.setup_a',setup_key::text,true);
end $$;
select set_config('request.jwt.claim.sub',current_setting('test.user_b'),true);
do $$
begin
  if exists(select 1 from public.trades where user_id=current_setting('test.user_a')::uuid) then
    raise exception 'Cross-user read allowed';
  end if;
  begin
    insert into public.trades(trade_date,symbol,direction,result_pct,setup_id)
      values(current_date,'CHECK','long',0,current_setting('test.setup_a')::uuid);
    raise exception 'Cross-user setup accepted';
  exception when foreign_key_violation then null;
  end;
end $$;
rollback;
