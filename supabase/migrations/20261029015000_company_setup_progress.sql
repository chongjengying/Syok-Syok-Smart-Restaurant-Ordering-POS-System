begin;
-- Progress describes saved setup data for the owner's first branch. It is not
-- an activation gate and does not grant access to any operational API.
create function public.get_company_setup_progress() returns jsonb
language plpgsql stable security definer set search_path=public,auth as $$
declare company_key uuid; branch_key uuid; branch_row public.branches; menu_ready boolean; checkout_ready boolean; staff_ready boolean;
begin
 company_key:=public.current_user_company_id();
 if company_key is null or not public.is_company_owner() then raise exception 'INSUFFICIENT_PERMISSION' using errcode='42501'; end if;
 select branch_id into branch_key from public.company_onboarding_requests
  where user_id=auth.uid() and company_id=company_key and completed_at is not null;
 select * into branch_row from public.branches where id=branch_key and company_id=company_key and status='ACTIVE';
 if not found or not public.can_access_branch(branch_key) then raise exception 'SETUP_BRANCH_UNAVAILABLE'; end if;
 select exists(select 1 from public.products p
   join public.categories c on c.id=p.category_id and c.company_id=company_key and c.status=true
   join public.branch_products bp on bp.product_id=p.id and bp.company_id=company_key and bp.branch_id=branch_key
   where p.company_id=company_key and p.status=true and bp.selling_enabled and bp.available and not bp.sold_out
     and coalesce(bp.price_override,p.sell_price)>=0 and public.branch_modifier_configuration_valid(p.id,branch_key)) into menu_ready;
 checkout_ready:=jsonb_typeof(branch_row.configuration->'payment')='object'
  and jsonb_typeof(branch_row.configuration->'receipt_config')='object'
  and branch_row.configuration->'receipt_config'<>'{}'::jsonb
  and (branch_row.configuration#>'{payment,cashEnabled}'='true'::jsonb
    or branch_row.configuration#>'{payment,cardEnabled}'='true'::jsonb
    or branch_row.configuration#>'{payment,qrEnabled}'='true'::jsonb);
 select exists(select 1 from public.staff st
   join public.roles r on r.id=st.role_id and r.company_id=company_key and r.scope='COMPANY' and r.is_active
   join public.profiles p on p.id=st.legacy_profile_id and p.company_id=company_key and p.status='ACTIVE'
   join public.staff_branch_assignments a on a.staff_id=p.id and a.branch_id=branch_key and a.status='ACTIVE'
   join public.staff_pin_credentials_v2 pin on pin.staff_id=st.id and pin.pin_hash is not null and pin.status in ('ACTIVE','TEMPORARY_RESET')
   where st.company_id=company_key and st.active) into staff_ready;
 return jsonb_build_object('branch_name',branch_row.name,'menu',coalesce(menu_ready,false),
  'checkout',coalesce(checkout_ready,false),'staff',coalesce(staff_ready,false));
end $$;
revoke all on function public.get_company_setup_progress() from public,anon;
grant execute on function public.get_company_setup_progress() to authenticated;
commit;
