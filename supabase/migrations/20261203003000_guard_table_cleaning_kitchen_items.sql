begin;

-- Preserve the existing completion function's authorization, row lock,
-- idempotent AVAILABLE handling and audit; reject unfinished kitchen items.
do $migration$
declare
  definition text;
  marker constant text := ' update public.restaurant_tables set status=''AVAILABLE'',cleaning_completed_at=';
  replacement text;
begin
  select pg_get_functiondef('public.complete_table_cleaning(uuid,text)'::regprocedure) into definition;
  if position(marker in definition) = 0
     or position('KITCHEN_ITEMS_NOT_FULFILLED' in definition) > 0 then
    raise exception 'Unexpected table cleaning function; review required';
  end if;
  replacement := $guard$
 if exists (
   select 1 from public.orders o
   join public.order_items i on i.order_id = o.id
   where o.restaurant_table_id = t.id
     and i.item_status in ('SUBMITTED','PREPARING','READY')
 ) then
   raise exception 'KITCHEN_ITEMS_NOT_FULFILLED';
 end if;
$guard$ || marker;
  execute replace(definition, marker, replacement);
end $migration$;

notify pgrst, 'reload schema';
commit;
