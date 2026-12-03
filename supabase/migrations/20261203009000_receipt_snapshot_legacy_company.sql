begin;
-- Historical orders can have a NULL company_id. Their required branch remains
-- authoritative; a conflicting non-null company is still rejected.
do $migration$
declare definition text;
begin
 select pg_get_functiondef('public.issue_paid_order_receipt()'::regprocedure) into definition;
 if position('where b.id=new.branch_id and b.company_id=new.company_id;' in definition)=0 then
   raise exception 'Unexpected receipt snapshot branch context; review required';
 end if;
 definition:=replace(definition,
   'where b.id=new.branch_id and b.company_id=new.company_id;',
   'where b.id=new.branch_id and (new.company_id is null or b.company_id=new.company_id);');
 execute definition;
end $migration$;
commit;
