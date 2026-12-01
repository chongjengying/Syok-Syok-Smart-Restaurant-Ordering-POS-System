begin;
-- Historical assignments from a former company are not returned in staff
-- detail and must not block administration in the current company.
do $$
declare signature text; d text; n text; subject text;
begin
 foreach signature in array array['public.admin_update_staff_record(uuid,text,text,uuid,boolean,uuid[])',
  'public.admin_update_staff(uuid,jsonb)','public.get_admin_staff_detail(uuid)'] loop
  select pg_get_functiondef(to_regprocedure(signature)) into d;
  subject:=case when signature like '%admin_update_staff_record%' then 'target' when signature like '%admin_update_staff(%' then 'target' else 'st' end;
  n:=replace(d, 'and (a.status=''ACTIVE'' or (a.status=''INACTIVE'' and a.removed_at is null)) and not public.can_access_branch(a.branch_id)',
    'and exists(select 1 from public.branches scoped_branch where scoped_branch.id=a.branch_id and scoped_branch.company_id='||subject||'.company_id) and (a.status=''ACTIVE'' or (a.status=''INACTIVE'' and a.removed_at is null)) and not public.can_access_branch(a.branch_id)');
  if n=d then raise exception 'STAFF_HISTORY_SCOPE_GUARD_NOT_APPLIED: %',signature; end if;
  execute n;
 end loop;
end $$;
commit;
