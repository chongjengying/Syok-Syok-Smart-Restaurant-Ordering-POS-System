begin;

-- A voucher is eligible when today matches any allowed day. The old inequality
-- rejected a list containing today whenever another allowed day was present.
do $patch$
declare definition text; target text := 'local_dow<>any(v.valid_days)';
begin
  definition := pg_get_functiondef('public.evaluate_order_discounts_internal(uuid,text)'::regprocedure);
  if position(target in definition)=0 then raise exception 'VOUCHER_WEEKDAY_GUARD_NOT_FOUND'; end if;
  execute replace(definition,target,'not (local_dow=any(v.valid_days))');
end $patch$;

notify pgrst,'reload schema';
commit;
