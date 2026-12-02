begin;

create index if not exists orders_company_created_id_idx
  on public.orders (company_id, created_at desc, id desc);
create index if not exists payments_branch_effective_at_idx
  on public.payments (branch_id, (coalesce(paid_at, created_at)));

create or replace function public.list_admin_orders(
  p_search text default null, p_status text default null, p_payment_status text default null,
  p_dining_mode text default null, p_date_from date default null, p_date_to date default null,
  p_limit integer default 25, p_offset integer default 0
) returns jsonb language plpgsql stable security invoker set search_path=public as $$
declare
  caller_company uuid := public.current_user_company_id();
  outlet_ids uuid[];
  search_pattern text := '%'||lower(nullif(btrim(p_search),''))||'%';
  safe_limit integer := least(greatest(coalesce(p_limit,25),1),100);
  safe_offset integer := greatest(coalesce(p_offset,0),0);
  result jsonb;
begin
  if not public.has_pos_permission('order.view') then raise exception 'INSUFFICIENT_PERMISSION'; end if;
  select array(select b.id from public.branches b where b.company_id=caller_company and public.can_access_branch(b.id)) into outlet_ids;

  with filtered as not materialized (
    select o.id,o.order_number,o.dining_mode,o.restaurant_table_id,o.user_id,o.status,o.payment_status,
      o.subtotal,o.discount,o.tax,o.service_charge,o.total,o.created_at,o.updated_at,t.table_number,
      coalesce(operator.name,staff.name) as staff_name
    from public.orders o
    left join public.restaurant_tables t on t.id=o.restaurant_table_id and t.branch_id=o.branch_id
    left join public.terminal_staff_sessions s on s.id=o.staff_session_id and s.company_id=o.company_id and s.branch_id=o.branch_id
    left join public.staff operator on operator.id=s.staff_record_id and operator.company_id=o.company_id
    left join public.profiles staff on staff.id=coalesce(o.created_by_staff_id,o.user_id) and staff.company_id=o.company_id
    where o.company_id=caller_company and o.branch_id=any(outlet_ids)
      and (search_pattern is null or lower(o.order_number) like search_pattern or lower(t.table_number) like search_pattern
        or lower(coalesce(operator.name,staff.name)) like search_pattern)
      and (nullif(p_status,'') is null or o.status=upper(p_status))
      and (nullif(p_payment_status,'') is null or o.payment_status=upper(p_payment_status))
      and (nullif(p_dining_mode,'') is null or o.dining_mode=lower(p_dining_mode))
      and (p_date_from is null or o.created_at>=p_date_from::timestamp at time zone 'Asia/Kuala_Lumpur')
      and (p_date_to is null or o.created_at<(p_date_to+1)::timestamp at time zone 'Asia/Kuala_Lumpur')
  ), requested_page as (
    select * from filtered order by created_at desc,id desc limit safe_limit offset safe_offset
  )
  select jsonb_build_object(
    'rows',coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at desc,r.id desc) from requested_page r),'[]'::jsonb),
    'total',(select count(*) from filtered),'limit',safe_limit,'offset',safe_offset
  ) into result;
  return result;
end $$;

create or replace function public.list_admin_payments(
  p_search text default null, p_method text default null, p_status text default null, p_provider_id text default null,
  p_date_from date default null, p_date_to date default null, p_limit integer default 25, p_offset integer default 0
) returns jsonb language plpgsql stable security invoker set search_path=public as $$
declare
  caller_company uuid := public.current_user_company_id();
  outlet_ids uuid[];
  search_pattern text := '%'||lower(nullif(btrim(p_search),''))||'%';
  safe_limit integer := least(greatest(coalesce(p_limit,25),1),100);
  safe_offset integer := greatest(coalesce(p_offset,0),0);
  result jsonb;
begin
  if not public.has_pos_permission('payment.view') then raise exception 'INSUFFICIENT_PERMISSION'; end if;
  select array(select b.id from public.branches b where b.company_id=caller_company and public.can_access_branch(b.id)) into outlet_ids;

  with filtered as not materialized (
    select p.id,p.payment_number,p.order_id,p.user_id,p.payment_method,p.provider_id,pp.display_name as provider_name,
      p.status,p.amount,p.provider,p.optional_reference_no,p.confirmed_by,p.confirmed_at,p.paid_at,p.created_at,o.order_number,
      coalesce(operator.name,staff.name) as staff_name
    from public.payments p
    join public.orders o on o.id=p.order_id and o.company_id=caller_company and o.branch_id=p.branch_id
    left join public.terminal_staff_sessions s on s.id=p.staff_session_id and s.company_id=o.company_id and s.branch_id=o.branch_id
    left join public.staff operator on operator.id=s.staff_record_id and operator.company_id=o.company_id
    left join public.profiles staff on staff.id=coalesce(s.staff_id,p.user_id) and staff.company_id=o.company_id
    left join public.payment_providers pp on pp.provider_id=p.provider_id
    where p.branch_id=any(outlet_ids)
      and (search_pattern is null or lower(p.payment_number) like search_pattern or lower(o.order_number) like search_pattern
        or lower(coalesce(operator.name,staff.name)) like search_pattern or lower(pp.display_name) like search_pattern
        or lower(p.optional_reference_no) like search_pattern)
      and (nullif(p_method,'') is null or p.payment_method=upper(p_method))
      and (nullif(p_status,'') is null or p.status=upper(p_status))
      and (nullif(p_provider_id,'') is null or p.provider_id=upper(p_provider_id))
      and (p_date_from is null or coalesce(p.paid_at,p.created_at)>=p_date_from::timestamp at time zone 'Asia/Kuala_Lumpur')
      and (p_date_to is null or coalesce(p.paid_at,p.created_at)<(p_date_to+1)::timestamp at time zone 'Asia/Kuala_Lumpur')
  ), requested_page as (
    select * from filtered order by created_at desc,id desc limit safe_limit offset safe_offset
  )
  select jsonb_build_object(
    'rows',coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at desc,r.id desc) from requested_page r),'[]'::jsonb),
    'total',(select count(*) from filtered),'limit',safe_limit,'offset',safe_offset
  ) into result;
  return result;
end $$;

-- Keep older callers on the same authorized list implementation.
create or replace function public.list_admin_payments(
  p_search text default null, p_method text default null, p_status text default null,
  p_date_from date default null, p_date_to date default null, p_limit integer default 25, p_offset integer default 0
) returns jsonb language sql stable set search_path=public as $$
  select public.list_admin_payments(p_search,p_method,p_status,null::text,p_date_from,p_date_to,p_limit,p_offset)
$$;

revoke all on function public.list_admin_orders(text,text,text,text,date,date,integer,integer),
  public.list_admin_payments(text,text,text,text,date,date,integer,integer),
  public.list_admin_payments(text,text,text,date,date,integer,integer) from public,anon;
grant execute on function public.list_admin_orders(text,text,text,text,date,date,integer,integer),
  public.list_admin_payments(text,text,text,text,date,date,integer,integer),
  public.list_admin_payments(text,text,text,date,date,integer,integer) to authenticated;

notify pgrst,'reload schema';
commit;
