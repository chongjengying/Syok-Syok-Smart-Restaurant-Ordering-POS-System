begin;

-- Shift timestamps are displayed in the branch's configured timezone, not
-- the browser's timezone. Keep the existing summary authorization intact.
do $$
declare definition text; updated text;
begin
  select pg_get_functiondef('public.cashier_shift_summary(uuid)'::regprocedure) into definition;
  updated:=replace(definition,
    '''branchName'',(select name from public.branches where id=sh.branch_id),''terminalName''',
    '''branchName'',(select name from public.branches where id=sh.branch_id),''branchTimezone'',(select timezone from public.branches where id=sh.branch_id),''terminalName''');
  if updated=definition then raise exception 'SHIFT_BRANCH_TIMEZONE_PROJECTION_NOT_APPLIED'; end if;
  execute updated;
end $$;

commit;
