begin;
-- Scoped subqueries no longer expose primary-key functional dependencies to GROUP BY.
do $$
declare definition text;
begin
  definition := pg_get_functiondef('public.get_admin_dashboard(date,date,text,text,text,uuid,uuid,text)'::regprocedure);
  definition := replace(definition, 'group by o.id', 'group by o.id,o.subtotal,o.discount,o.tax,o.service_charge,o.total,o.user_id');
  definition := replace(definition, 'group by staff.id', 'group by staff.id,staff.name,staff.role_name,staff.status');
  execute definition;
end $$;
commit;
