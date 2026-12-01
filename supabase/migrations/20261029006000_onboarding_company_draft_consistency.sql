begin;
create or replace function public.get_company_onboarding_draft() returns jsonb
language plpgsql stable security definer set search_path=public,auth as $$
declare result jsonb;
begin
 if public.get_company_onboarding_status() not in ('PENDING','BRANCH_PENDING') then raise exception 'ONBOARDING_NOT_AVAILABLE'; end if;
 select r.draft || case when c.id is null then '{}'::jsonb else jsonb_build_object(
  'companyName',c.name,'companyCode',c.code,'businessType',c.business_type,'country',c.country,'registrationNo',coalesce(c.registration_no,'')
 ) end into result
 from public.company_onboarding_requests r left join public.companies c on c.id=r.company_id
 where r.user_id=auth.uid() and r.completed_at is null;
 if not found then raise exception 'ONBOARDING_NOT_AVAILABLE'; end if;
 return result;
end $$;
commit;
