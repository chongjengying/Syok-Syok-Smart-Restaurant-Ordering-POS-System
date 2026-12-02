begin;

create or replace function public.save_company_onboarding_draft(p_draft jsonb) returns void
language plpgsql security definer set search_path=public,auth as $$
declare field text; entry jsonb;
begin
 if public.get_company_onboarding_status() not in ('PENDING','BRANCH_PENDING') then raise exception 'ONBOARDING_NOT_AVAILABLE'; end if;
 if jsonb_typeof(p_draft) is distinct from 'object' then raise exception 'INVALID_DRAFT'; end if;
 for field,entry in select key,value from jsonb_each(p_draft) loop
  if field not in ('companyName','companyCode','businessType','country','registrationNo','branchName','branchCode','branchAddress','branchTimezone','branchCurrency','operatingHours','taxEnabled','taxName','taxRate','taxMode') or jsonb_typeof(entry)<>'string'
   or length(entry #>> '{}') > (case when field in ('companyCode','branchCode') then 30 when field='branchAddress' then 500 else 120 end) then raise exception 'INVALID_DRAFT'; end if;
 end loop;
 update public.company_onboarding_requests set draft=p_draft where user_id=auth.uid() and completed_at is null;
 if not found then raise exception 'ONBOARDING_NOT_AVAILABLE'; end if;
end $$;

create function public.complete_onboarding_branch_details(p_payload jsonb) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare request public.company_onboarding_requests%rowtype; company public.companies%rowtype; outcome jsonb; branch_key uuid; enabled boolean; rate numeric; field text; entry jsonb;
begin
 if public.get_company_onboarding_status() not in ('BRANCH_PENDING','COMPLETE') then raise exception 'ONBOARDING_NOT_AVAILABLE'; end if;
 select * into request from public.company_onboarding_requests where user_id=auth.uid() for update;
 if not found or not exists(select 1 from public.company_owners where company_id=request.company_id and user_id=auth.uid()) then raise exception 'ONBOARDING_NOT_AVAILABLE'; end if;
 if request.completed_at is not null then return jsonb_build_object('company_id',request.company_id,'branch_id',request.branch_id); end if;
 if jsonb_typeof(p_payload) is distinct from 'object' then raise exception 'INVALID_BRANCH_INFORMATION'; end if;
 for field,entry in select key,value from jsonb_each(p_payload) loop
  if field not in ('branchName','branchCode','branchAddress','branchTimezone','branchCurrency','operatingHours','taxEnabled','taxName','taxRate','taxMode') or jsonb_typeof(entry)<>'string' then raise exception 'INVALID_BRANCH_INFORMATION'; end if;
 end loop;
 select * into company from public.companies where id=request.company_id and status='ACTIVE';
 if not found then raise exception 'COMPANY_NOT_AVAILABLE'; end if;
 if length(btrim(coalesce(p_payload->>'branchAddress',''))) not between 1 and 500
  or length(btrim(coalesce(p_payload->>'operatingHours',''))) not between 1 and 120
  or not exists(select 1 from pg_timezone_names where name=p_payload->>'branchTimezone')
  or p_payload->>'branchCurrency' is distinct from company.currency_code::text
  or coalesce(p_payload->>'taxEnabled','') not in ('true','false')
  or coalesce(p_payload->>'taxMode','') not in ('EXCLUSIVE','INCLUSIVE')
  or coalesce(p_payload->>'taxRate','') !~ '^([0-9]{1,3})(\.[0-9]{1,4})?$'
  or length(btrim(coalesce(p_payload->>'taxName',''))) not between 1 and 80 then raise exception 'INVALID_BRANCH_INFORMATION'; end if;
 rate:=(p_payload->>'taxRate')::numeric; enabled:=(p_payload->>'taxEnabled')::boolean;
 if rate>100 or (not enabled and rate<>0) then raise exception 'INVALID_BRANCH_INFORMATION'; end if;
 outcome:=public.complete_onboarding_branch(p_payload->>'branchName',p_payload->>'branchCode');
 branch_key:=(outcome->>'branch_id')::uuid;
 update public.branches set address=btrim(p_payload->>'branchAddress'),timezone=p_payload->>'branchTimezone',
  currency_code=company.currency_code,configuration=configuration||jsonb_build_object(
   'operating_hours',btrim(p_payload->>'operatingHours'),'tax_enabled',enabled,'tax_name',btrim(p_payload->>'taxName'),
   'tax_rate',rate,'tax_mode',p_payload->>'taxMode','service_charge_enabled',false,'service_charge_rate',0)
 where id=branch_key and company_id=company.id;
 insert into public.audit_logs(actor_id,actor_auth_user_id,company_id,branch_id,action,entity_type,entity_id,metadata)
 values(auth.uid(),auth.uid(),company.id,branch_key,'BRANCH_CONFIGURATION_CREATED','BRANCH',branch_key,jsonb_build_object('taxEnabled',enabled,'taxRate',rate,'taxMode',p_payload->>'taxMode'));
 return outcome;
end $$;
revoke all on function public.complete_onboarding_branch(text,text) from public,anon,authenticated;
revoke all on function public.complete_onboarding_branch_details(jsonb) from public,anon;
grant execute on function public.complete_onboarding_branch_details(jsonb) to authenticated;
commit;
