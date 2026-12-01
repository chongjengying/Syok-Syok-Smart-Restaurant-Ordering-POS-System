begin;

-- An empty list keeps the existing voucher behaviour. Restricted vouchers use
-- company-owned role IDs, so a similarly named role in another tenant is not enough.
alter table public.vouchers add column allowed_role_ids uuid[] not null default '{}';

create function public.validate_voucher_allowed_roles() returns trigger
language plpgsql security definer set search_path=public as $$
begin
  if array_position(new.allowed_role_ids, null) is not null
     or cardinality(new.allowed_role_ids) > 100
     or (select count(*) from unnest(new.allowed_role_ids)) <>
        (select count(distinct role_id) from unnest(new.allowed_role_ids) role_id)
     or exists (
       select 1 from unnest(new.allowed_role_ids) role_id
       where not exists (select 1 from public.roles r
         where r.id=role_id and r.company_id=new.company_id and r.scope='COMPANY'
           and not r.is_system_locked)
     ) then
    raise exception 'VOUCHER_ROLE_INVALID';
  end if;
  return new;
end $$;
create trigger zy_voucher_allowed_roles before insert or update on public.vouchers
for each row execute function public.validate_voucher_allowed_roles();
revoke all on function public.validate_voucher_allowed_roles() from public,anon,authenticated;

create function public.voucher_role_allowed(p_voucher_id uuid) returns boolean
language sql stable security definer set search_path=public as $$
  select coalesce((select cardinality(v.allowed_role_ids)=0 or exists (
    select 1 from public.current_terminal_staff_session() s
    join public.staff st on st.id=s.staff_record_id and st.company_id=s.company_id and st.active
    join public.roles r on r.id=st.role_id and r.company_id=st.company_id
      and r.scope='COMPANY' and r.is_active
    where s.company_id=v.company_id and (v.branch_id is null or v.branch_id=s.branch_id)
      and st.role_id=any(v.allowed_role_ids)
  ) from public.vouchers v where v.id=p_voucher_id),false)
$$;
revoke all on function public.voucher_role_allowed(uuid) from public,anon,authenticated,service_role;

create function public.voucher_time_allowed(p_voucher_id uuid,p_branch_id uuid) returns boolean
language sql stable security definer set search_path=public as $$
  select coalesce((select
    (cardinality(v.valid_days)=0 or extract(dow from local_time.value)::smallint=any(v.valid_days))
    and (v.valid_time_from is null or local_time.value::time>=v.valid_time_from)
    and (v.valid_time_until is null or local_time.value::time<v.valid_time_until)
  from public.vouchers v
  cross join lateral (select clock_timestamp() at time zone coalesce(
    (select b.timezone from public.branches b where b.id=p_branch_id and b.company_id=v.company_id),
    (select c.timezone from public.companies c where c.id=v.company_id),
    'Asia/Kuala_Lumpur') as value) local_time
  where v.id=p_voucher_id),false)
$$;
revoke all on function public.voucher_time_allowed(uuid,uuid) from public,anon,authenticated,service_role;

-- Check the current staff role at every authoritative application and payment.
do $patch$
declare definition text; original text;
begin
  definition:=pg_get_functiondef('public.evaluate_order_discounts_internal(uuid,text)'::regprocedure);
  original:='   if not found then raise exception ''VOUCHER_NOT_FOUND''; end if;';
  if position(original in definition)=0 then raise exception 'VOUCHER_EVALUATOR_PATCH_TARGET_MISSING'; end if;
  definition:=replace(definition,original,original||E'\n   if not public.voucher_role_allowed(v.id) then raise exception ''VOUCHER_ROLE_FORBIDDEN'' using errcode=''42501''; end if;');
  execute definition;

  definition:=pg_get_functiondef('public.finalize_order_voucher_redemption()'::regprocedure);
  original:='  select * into v from public.vouchers where id=new.voucher_id for update;';
  if position(original in definition)=0 then raise exception 'VOUCHER_FINALIZE_PATCH_TARGET_MISSING'; end if;
  definition:=replace(definition,original,original||E'\n  if v.id is not null and not public.voucher_role_allowed(v.id) then raise exception ''VOUCHER_ROLE_FORBIDDEN'' using errcode=''42501''; end if;');
  execute definition;

  definition:=pg_get_functiondef('public.validate_voucher(text,numeric,text)'::regprocedure);
  original:=' if not found then raise exception ''DISCOUNT_NOT_FOUND_OR_FORBIDDEN'' using errcode=''42501''; end if;';
  if position(original in definition)=0 then raise exception 'VOUCHER_VALIDATE_PATCH_TARGET_MISSING'; end if;
  definition:=replace(definition,original,original||E'\n if not public.voucher_role_allowed(v.id) then raise exception ''VOUCHER_ROLE_FORBIDDEN'' using errcode=''42501''; end if;\n if not public.voucher_time_allowed(v.id,(public.current_terminal_staff_session()).branch_id) then raise exception ''VOUCHER_TIME_NOT_ALLOWED''; end if;');
  execute definition;

  definition:=pg_get_functiondef('public.get_order_vouchers(uuid,text)'::regprocedure);
  original:='when now() >= v.expires_at then ''EXPIRED''';
  if position(original in definition)=0 then raise exception 'VOUCHER_LIST_PATCH_TARGET_MISSING'; end if;
  definition:=replace(definition,original,original||E' when not public.voucher_role_allowed(v.id) then ''ROLE_NOT_ALLOWED'' when not public.voucher_time_allowed(v.id,o.branch_id) then ''TIME_NOT_ALLOWED''');
  definition:=replace(definition,'when ''AVAILABLE'' then ''Available''', 'when ''ROLE_NOT_ALLOWED'' then ''Staff role not allowed'' when ''TIME_NOT_ALLOWED'' then ''Not available at this time'' when ''AVAILABLE'' then ''Available''');
  execute definition;

  definition:=pg_get_functiondef('public.get_available_vouchers(uuid,text)'::regprocedure);
  original:='and v.status=''ACTIVE'' and now() between v.starts_at and v.expires_at';
  if position(original in definition)=0 then raise exception 'VOUCHER_AVAILABLE_PATCH_TARGET_MISSING'; end if;
  definition:=replace(definition,original,original||' and public.voucher_role_allowed(v.id) and public.voucher_time_allowed(v.id,o.branch_id)');
  execute definition;

  definition:=pg_get_functiondef('public.apply_voucher_to_order(uuid,text)'::regprocedure);
  original:='''VOUCHER_NOT_FOUND'',''VOUCHER_INACTIVE''';
  if position(original in definition)=0 then raise exception 'VOUCHER_ERROR_PATCH_TARGET_MISSING'; end if;
  definition:=replace(definition,original,'''VOUCHER_ROLE_FORBIDDEN'',''VOUCHER_TIME_NOT_ALLOWED'',''VOUCHER_DAY_NOT_ALLOWED'','||original);
  execute definition;
end $patch$;

notify pgrst,'reload schema';
commit;
