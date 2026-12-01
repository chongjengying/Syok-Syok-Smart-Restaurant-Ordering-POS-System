begin;

-- Device staff sessions remain bound to their terminal. Email-backed account
-- profiles require a verified, unbanned Auth identity for tenant context.
do $patch$
declare definition text; name text;
begin
  foreach name in array array['public.current_pos_role()', 'public.current_user_company_id()', 'public.get_my_permissions()'] loop
    select pg_get_functiondef(name::regprocedure) into definition;
    if position('p.id=auth.uid() and p.status=''ACTIVE''' in definition) = 0 then raise exception 'AUTH_CONTEXT_CHANGED: %', name; end if;
    definition := replace(definition, 'p.id=auth.uid() and p.status=''ACTIVE''',
      'p.id=auth.uid() and p.status=''ACTIVE'' and exists (select 1 from auth.users verified_account where verified_account.id=p.id and verified_account.email_confirmed_at is not null and not coalesce(verified_account.is_anonymous,false) and (verified_account.banned_until is null or verified_account.banned_until<=now()))');
    execute definition;
  end loop;
end $patch$;

alter table public.company_onboarding_requests add column draft jsonb not null default '{}'::jsonb
  check (jsonb_typeof(draft)='object');

create function public.get_company_onboarding_draft() returns jsonb
language plpgsql stable security definer set search_path=public,auth as $$
declare result jsonb;
begin
  if public.get_company_onboarding_status() is distinct from 'PENDING' then raise exception 'ONBOARDING_NOT_AVAILABLE'; end if;
  select draft into result from public.company_onboarding_requests where user_id=auth.uid() and completed_at is null;
  if not found then raise exception 'ONBOARDING_NOT_AVAILABLE'; end if;
  return result;
end $$;

create function public.save_company_onboarding_draft(p_draft jsonb) returns void
language plpgsql security definer set search_path=public,auth as $$
declare field text; entry jsonb;
begin
  if public.get_company_onboarding_status() is distinct from 'PENDING' then raise exception 'ONBOARDING_NOT_AVAILABLE'; end if;
  if jsonb_typeof(p_draft) is distinct from 'object' then raise exception 'INVALID_DRAFT'; end if;
  for field,entry in select key,value from jsonb_each(p_draft) loop
    if field not in ('companyName','companyCode','branchName','branchCode') or jsonb_typeof(entry)<>'string'
      or length(entry #>> '{}') > (case when field in ('companyCode','branchCode') then 30 else 120 end)
      then raise exception 'INVALID_DRAFT'; end if;
  end loop;
  update public.company_onboarding_requests set draft=p_draft where user_id=auth.uid() and completed_at is null;
  if not found then raise exception 'ONBOARDING_NOT_AVAILABLE'; end if;
end $$;

revoke all on function public.get_company_onboarding_draft(), public.save_company_onboarding_draft(jsonb) from public,anon;
grant execute on function public.get_company_onboarding_draft(), public.save_company_onboarding_draft(jsonb) to authenticated;
commit;
