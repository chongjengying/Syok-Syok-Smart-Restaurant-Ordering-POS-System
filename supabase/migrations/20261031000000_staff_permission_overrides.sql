begin;

create table public.staff_permission_overrides (
  staff_id uuid not null references public.staff(id) on delete cascade,
  permission_id uuid not null references public.permissions(id) on delete restrict,
  granted boolean not null,
  granted_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (staff_id, permission_id)
);
alter table public.staff_permission_overrides enable row level security;
revoke all on public.staff_permission_overrides from public, anon, authenticated;
grant all on public.staff_permission_overrides to service_role;

-- Apply a staff-specific grant or denial over the staff member's role defaults.
create or replace function public.get_my_permissions()
returns text[] language sql stable security definer set search_path=public as $$
  with context as (select public.current_terminal_staff_session() as session), identity as (
    select st.id as staff_id, st.role_id, st.company_id
    from context ctx
    join public.staff st on st.id=(ctx.session).staff_record_id and st.active
    join public.companies c on c.id=st.company_id and c.status='ACTIVE'
    join public.roles r on r.id=st.role_id and r.company_id=st.company_id and r.scope='COMPANY' and r.is_active
    where (ctx.session).id is not null
    union all
    select st.id as staff_id, p.role_id, p.company_id
    from public.profiles p
    join context ctx on (ctx.session).id is null
    join public.companies c on c.id=p.company_id and c.status='ACTIVE'
    join public.roles r on r.id=p.role_id and r.company_id=p.company_id and r.scope='COMPANY' and r.is_active
    left join public.staff st on st.legacy_profile_id=p.id and st.company_id=p.company_id
    where p.id=auth.uid() and p.status='ACTIVE'
      and not exists(select 1 from public.terminal_staff_sessions s where s.auth_session_id=nullif(auth.jwt()->>'session_id','')::uuid)
  )
  select coalesce(array_agg(pm.code order by pm.code),'{}'::text[])
  from identity i
  join public.roles r on r.id=i.role_id and r.company_id=i.company_id and r.scope='COMPANY' and r.is_active
  join public.permissions pm on pm.is_active and pm.scope='COMPANY_ASSIGNABLE'
  left join public.role_permissions rp on rp.role_id=r.id and rp.permission_id=pm.id
  left join public.staff_permission_overrides spo on spo.staff_id=i.staff_id and spo.permission_id=pm.id
  where coalesce(spo.granted, rp.permission_id is not null);
$$;

create or replace function public.get_admin_staff_permissions(p_staff_id uuid)
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare target public.staff; result jsonb;
begin
  if not public.has_pos_permission('user.view') then raise exception 'INSUFFICIENT_PERMISSION'; end if;
  select * into target from public.staff where id=p_staff_id and company_id=public.current_user_company_id();
  if not found or not public.can_access_branch(target.branch_id)
    or exists(select 1 from public.staff_branch_assignments a
      join public.branches b on b.id=a.branch_id and b.company_id=target.company_id
      where a.staff_id=target.legacy_profile_id
        and (a.status='ACTIVE' or (a.status='INACTIVE' and a.removed_at is null))
        and not public.can_access_branch(a.branch_id)) then
    raise exception 'STAFF_NOT_FOUND';
  end if;
  select jsonb_build_object('permissions',coalesce(jsonb_agg(jsonb_build_object(
    'code',pm.code,'module',pm.module,'label',pm.description,
    'roleGranted',rp.permission_id is not null,'override',spo.granted,
    'granted',coalesce(spo.granted,rp.permission_id is not null)
  ) order by pm.module,pm.description,pm.code),'[]'::jsonb)) into result
  from public.permissions pm
  left join public.role_permissions rp on rp.role_id=target.role_id and rp.permission_id=pm.id
  left join public.staff_permission_overrides spo on spo.staff_id=target.id and spo.permission_id=pm.id
  where pm.is_active and pm.scope='COMPANY_ASSIGNABLE';
  return result;
end $$;

create or replace function public.set_admin_staff_permissions(p_staff_id uuid,p_permission_codes text[])
returns text[] language plpgsql security definer set search_path=public as $$
declare target public.staff; requested text[]; previous text[]; unknown_count integer;
begin
  if not public.has_pos_permission('user.edit') then raise exception 'INSUFFICIENT_PERMISSION'; end if;
  select * into target from public.staff where id=p_staff_id and company_id=public.current_user_company_id() for update;
  if not found or not public.can_access_branch(target.branch_id)
    or exists(select 1 from public.staff_branch_assignments a
      join public.branches b on b.id=a.branch_id and b.company_id=target.company_id
      where a.staff_id=target.legacy_profile_id
        and (a.status='ACTIVE' or (a.status='INACTIVE' and a.removed_at is null))
        and not public.can_access_branch(a.branch_id)) then
    raise exception 'STAFF_NOT_FOUND';
  end if;
  if exists(select 1 from public.roles where id=target.role_id and name='ADMIN') then
    raise exception 'STAFF_ADMIN_PERMISSIONS_PROTECTED';
  end if;
  select coalesce(array_agg(distinct requested_code order by requested_code),'{}') into requested
  from unnest(coalesce(p_permission_codes,'{}')) as requested_codes(requested_code);
  select count(*) into unknown_count from unnest(requested) as requested_codes(requested_code)
    left join public.permissions pm on pm.code=requested_code and pm.is_active and pm.scope='COMPANY_ASSIGNABLE'
    where pm.id is null;
  if unknown_count>0 then raise exception 'PERMISSION_NOT_COMPANY_ASSIGNABLE'; end if;

  select coalesce(array_agg(pm.code order by pm.code),'{}') into previous
  from public.permissions pm
  left join public.role_permissions rp on rp.role_id=target.role_id and rp.permission_id=pm.id
  left join public.staff_permission_overrides spo on spo.staff_id=target.id and spo.permission_id=pm.id
  where pm.is_active and pm.scope='COMPANY_ASSIGNABLE' and coalesce(spo.granted,rp.permission_id is not null);

  delete from public.staff_permission_overrides where staff_id=target.id;
  insert into public.staff_permission_overrides(staff_id,permission_id,granted,granted_by,updated_at)
  select target.id,pm.id,(pm.code=any(requested)),auth.uid(),now()
  from public.permissions pm
  left join public.role_permissions rp on rp.role_id=target.role_id and rp.permission_id=pm.id
  where pm.is_active and pm.scope='COMPANY_ASSIGNABLE'
    and (pm.code=any(requested)) is distinct from (rp.permission_id is not null);
  perform public.write_pos_audit_diff('STAFF_PERMISSION_CHANGED','STAFF',target.id,null,
    jsonb_build_object('permissions',previous),jsonb_build_object('permissions',requested));
  return requested;
end $$;

revoke all on function public.get_admin_staff_permissions(uuid),public.set_admin_staff_permissions(uuid,text[]) from public,anon;
grant execute on function public.get_admin_staff_permissions(uuid),public.set_admin_staff_permissions(uuid,text[]) to authenticated;

commit;
