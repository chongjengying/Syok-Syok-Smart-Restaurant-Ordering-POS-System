begin;

-- Enrich the existing scoped shift summary without changing its permission or
-- reconciliation logic. Counts refer to completed payment entries, including
-- payments later partially refunded, matching paymentBreakdown's status set.
do $$
declare definition text; updated text;
begin
  select pg_get_functiondef('public.cashier_shift_summary(uuid)'::regprocedure) into definition;
  updated:=replace(definition,
    '''paymentBreakdown'',payments,''salesCount''',
    '''paymentBreakdown'',payments,''paymentCounts'',(select coalesce(jsonb_object_agg(payment_method,payment_count),''{}''::jsonb) from (select payment_method,count(*) payment_count from public.payments where cashier_shift_id=sh.id and status in (''PAID'',''REFUNDED'') group by payment_method) method_counts),''salesCount''');
  if updated=definition then raise exception 'SHIFT_PAYMENT_COUNTS_PROJECTION_NOT_APPLIED'; end if;
  execute updated;
end $$;

commit;
