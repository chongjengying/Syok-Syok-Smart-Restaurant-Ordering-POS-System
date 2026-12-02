begin;

-- Editing a person affects all their assignments and sessions. Require access
-- to every assigned branch rather than letting a branch manager alter staff in
-- another branch through a shared staff record.
do $$
declare d text; n text;
begin
 select pg_get_functiondef('public.admin_update_staff_record(uuid,text,text,uuid,boolean,uuid[])'::regprocedure) into d;
 n:=replace(d,'  select * into branch_row from public.branches', $guard$
  if not public.can_access_branch(target.branch_id) or not public.can_access_branch(p_branch_id)
    or exists(select 1 from public.staff_branch_assignments a where a.staff_id=target.legacy_profile_id
      and (a.status='ACTIVE' or (a.status='INACTIVE' and a.removed_at is null)) and not public.can_access_branch(a.branch_id))
    or exists(select 1 from unnest(coalesce(p_additional_branch_ids,'{}'::uuid[])) b where not public.can_access_branch(b))
  then raise exception 'INSUFFICIENT_PERMISSION'; end if;
  select * into branch_row from public.branches$guard$);
 if n=d then raise exception 'STAFF_UPDATE_SCOPE_GUARD_NOT_APPLIED'; end if;
 execute n;

 select pg_get_functiondef('public.admin_update_staff(uuid,jsonb)'::regprocedure) into d;
 n:=replace(d,'  requested_role:=upper(', $guard$
  if not public.can_access_branch(target.branch_id)
    or exists(select 1 from public.staff_branch_assignments a where a.staff_id=target.id
      and (a.status='ACTIVE' or (a.status='INACTIVE' and a.removed_at is null)) and not public.can_access_branch(a.branch_id))
  then raise exception 'INSUFFICIENT_PERMISSION'; end if;
  requested_role:=upper($guard$);
 if n=d then raise exception 'PROFILE_UPDATE_SCOPE_GUARD_NOT_APPLIED'; end if;
 execute n;

 select pg_get_functiondef('public.get_admin_staff_detail(uuid)'::regprocedure) into d;
 n:=replace(d,'  if not found then raise exception ''STAFF_NOT_FOUND''; end if;', $guard$
  if not found or not public.can_access_branch(st.branch_id)
    or exists(select 1 from public.staff_branch_assignments a where a.staff_id=st.legacy_profile_id
      and (a.status='ACTIVE' or (a.status='INACTIVE' and a.removed_at is null)) and not public.can_access_branch(a.branch_id))
  then raise exception 'STAFF_NOT_FOUND'; end if;$guard$);
 if n=d then raise exception 'STAFF_DETAIL_SCOPE_GUARD_NOT_APPLIED'; end if;
 execute n;
end $$;

-- Platform membership alone is not an active or verified account.
create or replace function public.is_platform_administrator() returns boolean
language sql stable security definer set search_path=public,auth as $$
 select exists(select 1 from public.platform_administrators pa
   join auth.users u on u.id=pa.user_id
   left join public.profiles p on p.id=pa.user_id
   where pa.user_id=auth.uid() and pa.is_active and not coalesce(u.is_anonymous,false)
     and u.email_confirmed_at is not null and u.deleted_at is null
     and (u.banned_until is null or u.banned_until <= now())
     and (p.id is null or p.status='ACTIVE'))
$$;
commit;
