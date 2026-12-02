begin;

-- This read-only context describes the caller's own account. It does not grant
-- company permissions or replace the terminal staff-session checks.
create or replace function public.get_account_access_context()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare
  account auth.users%rowtype;
  member public.profiles%rowtype;
  company_status text;
begin
  if auth.uid() is null then
    raise exception 'AUTHENTICATION_REQUIRED';
  end if;

  select * into account from auth.users where id = auth.uid();
  if not found then raise exception 'AUTHENTICATION_REQUIRED'; end if;

  if account.is_anonymous then
    return jsonb_build_object('account_type', 'TERMINAL', 'email_verified', false);
  end if;

  select * into member from public.profiles where id = auth.uid();
  if member.id is not null then
    select status into company_status from public.companies where id = member.company_id;
  end if;

  return jsonb_build_object(
    'account_type', 'ACCOUNT',
    'email_verified', account.email_confirmed_at is not null,
    'platform_administrator', public.is_platform_administrator(),
    'membership', case when member.id is null then null else jsonb_build_object(
      'company_id', member.company_id,
      'company_status', company_status,
      'branch_id', member.branch_id,
      'role', member.role_name,
      'status', member.status
    ) end
  );
end;
$$;

revoke all on function public.get_account_access_context() from public, anon;
grant execute on function public.get_account_access_context() to authenticated;

commit;
