begin;

-- Compare the complete permission set while holding the same role lock used
-- by the existing writer. The original function remains the single writer.
create function public.set_role_permissions_checked(
  p_role_id uuid, p_permission_codes text[], p_expected_permission_codes text[]
) returns text[] language plpgsql security definer set search_path=public as $$
declare
  locked_role public.roles;
  actual text[];
  expected text[];
begin
  locked_role := public.require_company_role(p_role_id);
  if p_expected_permission_codes is null then
    raise exception 'EXPECTED_PERMISSIONS_REQUIRED' using errcode='22023';
  end if;
  select coalesce(array_agg(p.code order by p.code), '{}') into actual
    from public.role_permissions rp join public.permissions p on p.id=rp.permission_id
    where rp.role_id=locked_role.id;
  select coalesce(array_agg(distinct code order by code), '{}') into expected
    from unnest(p_expected_permission_codes) code;
  if actual is distinct from expected then
    raise exception 'ROLE_PERMISSIONS_CHANGED' using errcode='P0001';
  end if;
  return public.set_role_permissions(p_role_id,p_permission_codes);
end $$;

revoke all on function public.set_role_permissions_checked(uuid,text[],text[]) from public,anon;
grant execute on function public.set_role_permissions_checked(uuid,text[],text[]) to authenticated;
revoke execute on function public.set_role_permissions(uuid,text[]) from authenticated;

create function public.list_role_permission_snapshots()
returns table(role_id uuid, permission_codes text[]) language plpgsql stable security definer set search_path=public as $$
begin
  if not public.has_pos_permission('role.view') then
    raise exception 'INSUFFICIENT_PERMISSION' using errcode='42501';
  end if;
  return query select r.id, coalesce(array_agg(p.code::text order by p.code) filter (where p.code is not null), '{}'::text[])
  from public.roles r
  left join public.role_permissions rp on rp.role_id=r.id
  left join public.permissions p on p.id=rp.permission_id
  where r.company_id=public.current_user_company_id() and r.scope='COMPANY' and not r.is_system_locked
  group by r.id;
end $$;
revoke all on function public.list_role_permission_snapshots() from public,anon;
grant execute on function public.list_role_permission_snapshots() to authenticated;

-- Enrich the existing staff event, in the same transaction as the change.
do $migration$
declare
  definition text;
  needle text := 'previous:=to_jsonb(target);';
  tail_fragment text := '''STAFF'',target.id,null,previous,to_jsonb(target)';
begin
  select pg_get_functiondef('public.admin_update_staff_record(uuid,text,text,uuid,boolean,uuid[])'::regprocedure) into definition;
  if position(needle in definition)=0 or position(tail_fragment in definition)=0 then
    raise exception 'Unexpected staff update function; review required';
  end if;
  definition := replace(definition, needle, $before$
  previous:=to_jsonb(target) || jsonb_build_object('branchAssignments',
    (select coalesce(jsonb_agg(jsonb_build_object('branchId',a.branch_id,'isPrimary',a.is_primary,'status',a.status,'removedAt',a.removed_at) order by a.branch_id),'[]'::jsonb)
     from public.staff_branch_assignments a where a.staff_id=target.legacy_profile_id));
$before$);
  definition := replace(definition, tail_fragment, $after$
    'STAFF',target.id,null,previous,to_jsonb(target) || jsonb_build_object('branchAssignments',
      (select coalesce(jsonb_agg(jsonb_build_object('branchId',a.branch_id,'isPrimary',a.is_primary,'status',a.status,'removedAt',a.removed_at) order by a.branch_id),'[]'::jsonb)
       from public.staff_branch_assignments a where a.staff_id=target.legacy_profile_id))
$after$);
  execute definition;
end $migration$;
notify pgrst, 'reload schema';
commit;
