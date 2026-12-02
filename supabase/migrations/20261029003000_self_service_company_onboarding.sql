begin;

-- An onboarding request is created only when the Auth account is inserted.
-- Client metadata selects the workflow; it never grants membership or a role.
create table public.company_onboarding_requests (
  user_id uuid primary key references auth.users(id) on delete restrict,
  company_id uuid unique references public.companies(id) on delete restrict,
  branch_id uuid references public.branches(id) on delete restrict,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  check ((company_id is null and branch_id is null and completed_at is null)
      or (company_id is not null and branch_id is not null and completed_at is not null))
);
alter table public.company_onboarding_requests enable row level security;
revoke all on public.company_onboarding_requests from public, anon, authenticated;

-- Keep the existing staff and terminal registration paths intact.
do $patch$
declare definition text;
begin
  select pg_get_functiondef('public.handle_new_user()'::regprocedure) into definition;
  if position('if coalesce(new.is_anonymous, false) then' in definition) = 0 then
    raise exception 'AUTH_TRIGGER_CHANGED';
  end if;
  definition := replace(definition,
    'if coalesce(new.is_anonymous, false) then',
    $replacement$if tg_op = 'INSERT' and coalesce(new.raw_user_meta_data->>'company_onboarding', '') = 'true' and not coalesce(new.is_anonymous, false) then
    insert into public.company_onboarding_requests(user_id) values (new.id);
    return new;
  end if;
  if exists(select 1 from public.company_onboarding_requests where user_id = new.id and completed_at is null) then
    return new;
  end if;
  if coalesce(new.is_anonymous, false) then$replacement$);
  execute definition;
end $patch$;

create function public.get_company_onboarding_status() returns text
language sql stable security definer set search_path = public, auth as $$
  select case
    when u.id is null or coalesce(u.is_anonymous, false) then 'UNAVAILABLE'
    when r.user_id is null then 'UNAVAILABLE'
    when r.completed_at is not null then 'COMPLETE'
    when u.email_confirmed_at is null then 'EMAIL_UNVERIFIED'
    when u.banned_until > now() then 'UNAVAILABLE'
    else 'PENDING' end
  from auth.users u left join public.company_onboarding_requests r on r.user_id=u.id
  where u.id=auth.uid()
$$;

create function public.complete_company_onboarding(p_company_name text, p_company_code text, p_branch_name text, p_branch_code text)
returns jsonb language plpgsql security definer set search_path = public, auth as $$
declare
  request public.company_onboarding_requests%rowtype;
  account auth.users%rowtype;
  company_key uuid;
  branch_key uuid;
  admin_role uuid;
  owner_name text;
  company_code text := upper(btrim(coalesce(p_company_code,'')));
  branch_code text := upper(btrim(coalesce(p_branch_code,'')));
begin
  if auth.uid() is null then raise exception 'AUTHENTICATION_REQUIRED'; end if;
  select * into account from auth.users where id=auth.uid();
  if not found or coalesce(account.is_anonymous,false) or account.email_confirmed_at is null
    or account.banned_until > now() then raise exception 'ACCOUNT_NOT_ELIGIBLE'; end if;
  select * into request from public.company_onboarding_requests where user_id=auth.uid() for update;
  if not found then raise exception 'ONBOARDING_NOT_AVAILABLE'; end if;
  if request.completed_at is not null then
    return jsonb_build_object('company_id',request.company_id,'branch_id',request.branch_id);
  end if;
  if exists(select 1 from public.profiles where id=auth.uid()) then raise exception 'MEMBERSHIP_ALREADY_EXISTS'; end if;
  owner_name:=btrim(coalesce(account.raw_user_meta_data->>'full_name',''));
  if length(owner_name) not between 1 and 120 or length(btrim(coalesce(p_company_name,''))) not between 1 and 120
    or length(btrim(coalesce(p_branch_name,''))) not between 1 and 120
    or company_code !~ '^[A-Z0-9_-]{2,30}$' or branch_code !~ '^[A-Z0-9_-]{2,30}$'
    then raise exception 'INVALID_ONBOARDING_INFORMATION'; end if;
  insert into public.companies(code,name,currency_code,timezone,country,tax_enabled,tax_type,default_tax_rate)
    values(company_code,btrim(p_company_name),'MYR','Asia/Kuala_Lumpur','Malaysia',false,'TAX_EXEMPT',0)
    returning id into company_key;
  insert into public.branches(company_id,code,name,currency_code,timezone)
    values(company_key,branch_code,btrim(p_branch_name),'MYR','Asia/Kuala_Lumpur') returning id into branch_key;
  select id into admin_role from public.roles where company_id=company_key and name='ADMIN' and scope='COMPANY' and is_active;
  if admin_role is null then raise exception 'ADMIN_ROLE_NOT_AVAILABLE'; end if;
  insert into public.profiles(id,company_id,branch_id,role_id,role_name,name,username,email,password_hash,status)
    values(auth.uid(),company_key,branch_key,admin_role,'ADMIN',owner_name,'owner_'||replace(auth.uid()::text,'-',''),account.email,'supabase_managed','ACTIVE');
  update public.company_onboarding_requests set company_id=company_key,branch_id=branch_key,completed_at=now() where user_id=auth.uid();
  insert into public.audit_logs(actor_id,actor_auth_user_id,company_id,branch_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),auth.uid(),company_key,branch_key,'COMPANY_CREATED','COMPANY',company_key,jsonb_build_object('branchId',branch_key,'source','SELF_SERVICE'));
  return jsonb_build_object('company_id',company_key,'branch_id',branch_key);
exception when unique_violation then
  raise exception 'COMPANY_OR_BRANCH_CODE_EXISTS';
end $$;

revoke all on function public.get_company_onboarding_status(), public.complete_company_onboarding(text,text,text,text) from public, anon;
grant execute on function public.get_company_onboarding_status(), public.complete_company_onboarding(text,text,text,text) to authenticated;
commit;
