begin;

-- Preserve the existing display function's authorization and device context.
-- Explicit branch receipt keys take precedence over company defaults.
do $migration$
declare
  definition text;
  old_expression constant text := '(s->''receipt_config'') || config';
  new_expression constant text := $expression$
    (coalesce(s->'receipt_config','{}'::jsonb) || config ||
      coalesce((select b.configuration->'receipt_config' from public.branches b where b.id=branch),'{}'::jsonb) ||
      case when (select b.configuration->'receipt_config' ? 'receiptFooter' from public.branches b where b.id=branch)
        then jsonb_build_object('footerNote',(select b.configuration->'receipt_config'->'receiptFooter' from public.branches b where b.id=branch))
        else '{}'::jsonb end)
$expression$;
begin
  select pg_get_functiondef('public.get_pos_display_settings()'::regprocedure) into definition;
  if position(old_expression in definition)=0 then
    raise exception 'Unexpected POS display configuration; review required';
  end if;
  execute replace(definition,old_expression,new_expression);
end $migration$;

-- Progress is computed from current branch data and never changes setup state.
create function public.get_branch_setup_progress(p_branch_id uuid)
returns jsonb language plpgsql stable security definer set search_path=public,auth as $$
declare
  company_key uuid := public.current_user_company_id();
  branch_row public.branches;
  menu_ready boolean;
  checkout_ready boolean;
  staff_ready boolean;
  terminal_rows jsonb;
begin
  if company_key is null or not public.is_company_owner() then
    raise exception 'INSUFFICIENT_PERMISSION' using errcode='42501';
  end if;
  select * into branch_row from public.branches
    where id=p_branch_id and company_id=company_key and status='ACTIVE';
  if not found or not public.can_access_branch(p_branch_id) then
    raise exception 'SETUP_BRANCH_UNAVAILABLE' using errcode='42501';
  end if;
  select exists(select 1 from public.products p
    join public.categories c on c.id=p.category_id and c.company_id=company_key and c.status=true
    join public.branch_products bp on bp.product_id=p.id and bp.company_id=company_key and bp.branch_id=p_branch_id
    where p.company_id=company_key and p.status=true and bp.selling_enabled and bp.available and not bp.sold_out
      and coalesce(bp.price_override,p.sell_price)>=0 and public.branch_modifier_configuration_valid(p.id,p_branch_id))
    into menu_ready;
  checkout_ready:=jsonb_typeof(branch_row.configuration->'payment')='object'
    and jsonb_typeof(branch_row.configuration->'receipt_config')='object'
    and branch_row.configuration->'receipt_config'<>'{}'::jsonb
    and (branch_row.configuration#>'{payment,cashEnabled}'='true'::jsonb
      or branch_row.configuration#>'{payment,cardEnabled}'='true'::jsonb
      or branch_row.configuration#>'{payment,qrEnabled}'='true'::jsonb);
  select exists(select 1 from public.staff st
    join public.roles r on r.id=st.role_id and r.company_id=company_key and r.scope='COMPANY' and r.is_active
    join public.profiles p on p.id=st.legacy_profile_id and p.company_id=company_key and p.status='ACTIVE'
    join public.staff_branch_assignments a on a.staff_id=p.id and a.branch_id=p_branch_id and a.status='ACTIVE'
    join public.staff_pin_credentials_v2 pin on pin.staff_id=st.id and pin.pin_hash is not null and pin.status in ('ACTIVE','TEMPORARY_RESET')
    where st.company_id=company_key and st.active) into staff_ready;
  select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'code',t.terminal_code,
    'status',t.status,'registration_status',t.registration_status,'lock_status',t.lock_status)
    order by t.terminal_code,t.id),'[]'::jsonb) into terminal_rows
  from public.pos_terminals t where t.company_id=company_key and t.branch_id=p_branch_id and t.retired_at is null;
  return jsonb_build_object('branch_id',branch_row.id,'branch_name',branch_row.name,
    'menu',coalesce(menu_ready,false),'checkout',coalesce(checkout_ready,false),
    'staff',coalesce(staff_ready,false),'terminals',terminal_rows);
end $$;
revoke all on function public.get_branch_setup_progress(uuid) from public,anon;
grant execute on function public.get_branch_setup_progress(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
