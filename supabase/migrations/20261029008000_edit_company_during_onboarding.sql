begin;

create function public.update_onboarding_company(p_name text,p_code text,p_business_type text,p_country text,p_registration_no text)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare request public.company_onboarding_requests%rowtype; previous public.companies%rowtype; changed public.companies%rowtype;
 requested_code text:=upper(btrim(coalesce(p_code,''))); country_changed boolean;
begin
 if public.get_company_onboarding_status() is distinct from 'BRANCH_PENDING' or not public.is_company_owner() or not public.has_pos_permission('company.update') then raise exception 'ONBOARDING_NOT_AVAILABLE'; end if;
 select * into request from public.company_onboarding_requests where user_id=auth.uid() for update;
 if not found or request.completed_at is not null or request.company_id is null then raise exception 'ONBOARDING_NOT_AVAILABLE'; end if;
 select * into previous from public.companies where id=request.company_id and status='ACTIVE' for update;
 if not found or previous.id is distinct from public.current_user_company_id() then raise exception 'ONBOARDING_NOT_AVAILABLE'; end if;
 if length(btrim(coalesce(p_name,''))) not between 1 and 120 or requested_code !~ '^[A-Z0-9_-]{2,30}$'
 or p_business_type is null or p_business_type not in ('FOOD_BEVERAGE','RETAIL','SERVICES')
 or p_country is null or p_country not in ('Malaysia','Singapore','Thailand') or length(coalesce(p_registration_no,''))>120 then raise exception 'INVALID_COMPANY_INFORMATION'; end if;
 country_changed:=p_country is distinct from previous.country;
 if country_changed and (previous.tax_enabled or previous.default_tax_rate<>0 or previous.tax_registration_no is not null or previous.sst_registration_no is not null or exists(select 1 from public.branches where company_id=previous.id)) then raise exception 'COMPANY_COUNTRY_CHANGE_BLOCKED'; end if;
 if previous.name=btrim(p_name) and previous.code=requested_code and previous.business_type=p_business_type and previous.country=p_country and previous.registration_no is not distinct from nullif(btrim(p_registration_no),'') then
  return jsonb_build_object('company_id',previous.id);
 end if;
 update public.companies set name=btrim(p_name),code=requested_code,business_type=p_business_type,country=p_country,registration_no=nullif(btrim(p_registration_no),''),
 currency_code=case when country_changed then case p_country when 'Singapore' then 'SGD' when 'Thailand' then 'THB' else 'MYR' end else previous.currency_code end,
 timezone=case when country_changed then case p_country when 'Singapore' then 'Asia/Singapore' when 'Thailand' then 'Asia/Bangkok' else 'Asia/Kuala_Lumpur' end else previous.timezone end,
 tax_type=case when country_changed then case p_country when 'Singapore' then 'GST_EXEMPT' when 'Thailand' then 'VAT_EXEMPT' else 'TAX_EXEMPT' end else previous.tax_type end,updated_at=now()
 where id=previous.id returning * into changed;
 perform public.write_pos_audit_diff('COMPANY_UPDATED','COMPANY',changed.id,null,to_jsonb(previous),to_jsonb(changed));
 return jsonb_build_object('company_id',changed.id);
exception when unique_violation then raise exception 'COMPANY_CODE_EXISTS';
end $$;

revoke all on function public.update_onboarding_company(text,text,text,text,text) from public,anon;
grant execute on function public.update_onboarding_company(text,text,text,text,text) to authenticated;
commit;
