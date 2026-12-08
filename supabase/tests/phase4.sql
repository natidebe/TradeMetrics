-- Phase 4 check: run as the database owner after 0003_discipline.sql, with two Auth users.
-- Tags, reviews and checklist items stay private to their owner. All writes roll back.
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
declare review uuid := gen_random_uuid();
begin
  insert into public.trades(trade_date,symbol,direction,result_pct,tags)
    values('2026-08-03','CHECK4','long',0.5,array['A+','news']);
  insert into public.checklist_items(name) values('Phase 4 check: is the bias clear?');
  insert into public.reviews(id,period,period_start,reflection,actions)
    values(review,'week','2026-08-03','Phase 4 check','[{"text":"Stop after 2 losses","done":false}]');
  -- A retried push is an upsert on id: it must update, not duplicate.
  insert into public.reviews(id,period,period_start,reflection,actions)
    values(review,'week','2026-08-03','Edited','[]')
    on conflict (id) do update set reflection=excluded.reflection, actions=excluded.actions;
  if (select count(*) from public.reviews where period_start='2026-08-03' and period='week') <> 1 then
    raise exception 'Review upsert duplicated';
  end if;
  if (select reflection from public.reviews where id=review) <> 'Edited' then raise exception 'Review upsert did not update'; end if;
  begin
    insert into public.trades(trade_date,symbol,direction,result_pct,tags)
      values('2026-08-03','CHECK4','long',0.5,(select array_agg('t'||g) from generate_series(1,21) g));
    raise exception 'More than 20 tags accepted';
  exception when check_violation then null;
  end;
  begin
    update public.profiles set tilt_loss_streak=-1;
    raise exception 'Negative tilt limit accepted';
  exception when check_violation then null;
  end;
end $$;
select set_config('request.jwt.claim.sub',current_setting('test.user_b'),true);
do $$
begin
  if exists(select 1 from public.reviews where user_id=current_setting('test.user_a')::uuid)
     or exists(select 1 from public.checklist_items where user_id=current_setting('test.user_a')::uuid)
     or exists(select 1 from public.trades where symbol='CHECK4') then
    raise exception 'Cross-user read allowed';
  end if;
  update public.reviews set reflection='hijack' where user_id=current_setting('test.user_a')::uuid;
  if found then raise exception 'Cross-user update allowed'; end if;
  begin
    insert into public.reviews(user_id,period,period_start) values(current_setting('test.user_a')::uuid,'week','2026-08-10');
    raise exception 'Insert for another user accepted';
  exception when insufficient_privilege then null;
  end;
end $$;
rollback;
