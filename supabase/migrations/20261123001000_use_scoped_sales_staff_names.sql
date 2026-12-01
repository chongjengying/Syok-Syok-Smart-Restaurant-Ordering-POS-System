begin;

-- The browser can read branch-scoped profile names through RLS. The private
-- staff directory stays private, including when sales lists run as the caller.
do $patch$
declare
  target regprocedure;
  definition text;
  private_staff_join text := E'    left join public.staff operator on operator.id=s.staff_record_id and operator.company_id=o.company_id\n';
  order_session_join text := E'    left join public.terminal_staff_sessions s on s.id=o.staff_session_id and s.company_id=o.company_id and s.branch_id=o.branch_id\n';
begin
  foreach target in array array[
    'public.list_admin_orders(text,text,text,text,date,date,integer,integer)'::regprocedure,
    'public.list_admin_payments(text,text,text,text,date,date,integer,integer)'::regprocedure
  ] loop
    definition := pg_get_functiondef(target);
    if position(private_staff_join in definition)=0 or position('coalesce(operator.name,staff.name)' in definition)=0 then
      raise exception 'SALES_LIST_STAFF_JOIN_TARGET_MISSING';
    end if;
    definition := replace(definition,private_staff_join,'');
    definition := replace(definition,order_session_join,'');
    execute replace(definition,'coalesce(operator.name,staff.name)','staff.name');
  end loop;
end $patch$;

notify pgrst,'reload schema';
commit;
