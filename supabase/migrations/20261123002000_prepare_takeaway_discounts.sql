begin;

-- The existing prepare-to-pay step locks and validates the takeaway draft.
-- Price it here so checkout shows the automatic discount before taking cash.
do $patch$
declare
  definition text := pg_get_functiondef('public.set_takeaway_packaging(uuid,text[])'::regprocedure);
  previous_return text := E'  return ord;\n';
begin
  if position(previous_return in definition)=0 or position('  previous_packaging text[];' in definition)=0 then
    raise exception 'TAKEAWAY_PRICING_TARGET_MISSING';
  end if;

  definition := replace(definition,'  previous_packaging text[];',E'  previous_packaging text[];\n  voucher_code text;');
  execute replace(definition,previous_return,$pricing$  select v.code into voucher_code from public.vouchers v
  where v.id=ord.voucher_id and v.company_id=ord.company_id;
  perform public.evaluate_order_discounts_internal(ord.id,voucher_code);
  select * into ord from public.orders where id=p_order_id;
  return ord;
$pricing$);
end $patch$;

notify pgrst,'reload schema';
commit;
