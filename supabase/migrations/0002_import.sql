-- Seeding is internal to the auth trigger.
revoke execute on function public.seed_user_defaults(uuid) from public, anon, authenticated;

-- Serialize workbook imports for one journal. Labels and trades commit together.
create or replace function public.import_workbook(rows_json jsonb)
returns integer language plpgsql security invoker set search_path = public as $$
declare
  uid uuid := auth.uid();
  item jsonb;
  label_table text;
  label_name text;
  lookup_id uuid;
  ids jsonb;
  inserted integer := 0;
begin
  if uid is null then raise exception 'Sign in required'; end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 0));
  for item in select value from jsonb_array_elements(rows_json) loop
    if exists (select 1 from trades where user_id=uid and deleted_at is null
      and trade_date=(item->>'trade_date')::date and symbol=item->>'symbol'
      and direction=(item->>'direction')::trade_direction and result_pct=(item->>'result_pct')::numeric)
    then continue; end if;
    ids := '{}'::jsonb;
    foreach label_table in array array['sessions','setups','emotions'] loop
      label_name := item->>left(label_table,-1);
      if label_name is not null then
        execute format('insert into %I(user_id,name) values ($1,$2) on conflict(user_id,name) do update set name=excluded.name returning id',label_table)
          into lookup_id using uid,label_name;
        ids := ids || jsonb_build_object(label_table,lookup_id);
      end if;
    end loop;
    insert into trades(user_id,trade_date,symbol,direction,result_pct,note,session_id,setup_id,emotion_id)
      values(uid,(item->>'trade_date')::date,item->>'symbol',(item->>'direction')::trade_direction,
      (item->>'result_pct')::numeric,item->>'note',(ids->>'sessions')::uuid,(ids->>'setups')::uuid,(ids->>'emotions')::uuid);
    inserted := inserted+1;
  end loop;
  return inserted;
end $$;
revoke all on function public.import_workbook(jsonb) from public, anon;
grant execute on function public.import_workbook(jsonb) to authenticated;
