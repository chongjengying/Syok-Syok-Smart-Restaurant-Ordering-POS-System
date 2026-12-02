begin;

-- Both legacy and current entry points share terminal-aware authorization,
-- scope, row locks and the person/profile actor expected by the audit FKs.
create or replace function public.start_table_cleaning(p_table_id uuid,p_operation_key text)
returns public.restaurant_tables language plpgsql security definer set search_path=public as $$
declare t public.restaurant_tables; prior public.table_activity_logs;
  actor uuid:=coalesce((public.current_terminal_staff_session()).staff_id,auth.uid());
  operation_key text:=nullif(left(btrim(coalesce(p_operation_key,'')),128),'');
  previous_status text;
begin
  if not public.has_pos_permission('table.manage') then
    raise exception using errcode='42501',message='INSUFFICIENT_PERMISSION';
  end if;
  if operation_key is null then raise exception 'IDEMPOTENCY_KEY_REQUIRED'; end if;
  perform pg_advisory_xact_lock(hashtextextended('start-cleaning:'||actor::text||':'||operation_key,0));
  select rt.* into t from public.restaurant_tables rt join public.branches b on b.id=rt.branch_id
    where rt.id=p_table_id and b.company_id=public.current_user_company_id()
      and public.can_access_branch(rt.branch_id) for update of rt;
  if not found then raise exception 'TABLE_NOT_FOUND'; end if;
  select * into prior from public.table_activity_logs l
    where l.performed_by=actor and l.operation_key=operation_key and l.action='CLEANING_STARTED' limit 1;
  if found then
    if prior.restaurant_table_id<>t.id then raise exception 'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST'; end if;
    return t;
  end if;
  if t.status='CLEANING' then return t; end if;
  if t.status not in ('DIRTY','OCCUPIED') then raise exception 'TABLE_NOT_AWAITING_CLEANING'; end if;
  if exists(select 1 from public.orders o where o.restaurant_table_id=t.id
    and o.payment_status in ('UNPAID','PARTIALLY_PAID') and o.status in ('DRAFT','CONFIRMED','PREPARING','READY','SERVED'))
  then raise exception 'TABLE_HAS_ACTIVE_ORDER'; end if;
  if exists(select 1 from public.orders o join public.order_items i on i.order_id=o.id
    where o.restaurant_table_id=t.id and i.item_status in ('SUBMITTED','PREPARING','READY'))
  then raise exception 'KITCHEN_ITEMS_NOT_FULFILLED'; end if;
  previous_status:=t.status;
  update public.restaurant_tables set status='CLEANING',is_active=true,
    cleaning_started_at=clock_timestamp(),cleaning_started_by=actor where id=t.id returning * into t;
  perform public.log_table_activity(t.id,null,'CLEANING_STARTED',previous_status,'CLEANING',operation_key,'{}'::jsonb);
  return t;
end $$;

create or replace function public.start_table_cleaning(p_table_id uuid)
returns public.restaurant_tables language sql security definer set search_path=public as $$
  select public.start_table_cleaning(p_table_id,gen_random_uuid()::text);
$$;

do $patch$
declare definition text;
begin
  definition:=pg_get_functiondef('public.complete_table_cleaning(uuid,text)'::regprocedure);
  if position('cleaning_completed_by=auth.uid()' in definition)=0 then
    raise exception 'Unexpected cleaning completion actor; migration requires review';
  end if;
  definition:=replace(definition,'cleaning_completed_by=auth.uid()',
    'cleaning_completed_by=coalesce((public.current_terminal_staff_session()).staff_id,auth.uid())');
  execute definition;
end $patch$;

revoke all on function public.start_table_cleaning(uuid),public.start_table_cleaning(uuid,text) from public,anon;
grant execute on function public.start_table_cleaning(uuid),public.start_table_cleaning(uuid,text) to authenticated;
notify pgrst,'reload schema';
commit;
