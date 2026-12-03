begin;
-- Add branch-effective display settings to new receipts without changing old
-- receipt rows or the financial snapshot.
do $migration$
declare
  definition text;
  marker constant text := 'select coalesce(to_jsonb(s)-''password''-''secret'',''{}'') into restaurant from public.restaurant_system_settings s limit 1;';
  replacement text := $body$
 select coalesce(to_jsonb(s)-'password'-'secret','{}') into restaurant from public.restaurant_system_settings s limit 1;
 select coalesce(restaurant,'{}'::jsonb) || jsonb_build_object(
   'configuration_snapshot_version',1,
   'restaurant_info', effective->'restaurant_info',
   'timezone', effective->'timezone',
   'receipt_config', coalesce(effective->'receipt_config','{}'::jsonb) ||
     coalesce(c.receipt_configuration,'{}'::jsonb) ||
     coalesce(b.configuration->'receipt_config','{}'::jsonb) ||
     case when b.configuration->'receipt_config' ? 'receiptFooter'
       then jsonb_build_object('footerNote',b.configuration->'receipt_config'->'receiptFooter')
       else '{}'::jsonb end
 ) into restaurant
 from public.branches b join public.companies c on c.id=b.company_id
 cross join lateral (select public.effective_branch_settings(b.id) as effective) settings
 where b.id=new.branch_id and b.company_id=new.company_id;
 if restaurant is null then raise exception 'RECEIPT_BRANCH_CONTEXT_REQUIRED'; end if;
$body$;
begin
 select pg_get_functiondef('public.issue_paid_order_receipt()'::regprocedure) into definition;
 if position(marker in definition)=0 or position('configuration_snapshot_version' in definition)>0 then
   raise exception 'Unexpected receipt trigger; review required';
 end if;
 execute replace(definition,marker,replacement);
end $migration$;
commit;
