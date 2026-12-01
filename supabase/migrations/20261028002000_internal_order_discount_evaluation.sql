begin;

-- Automatic authoritative pricing is part of submitting/paying an order.
-- Public voucher application/removal retains its existing permission check.
do $patch$
declare definition text; target record; patched integer:=0;
  voucher_guard text:=$guard$if not public.has_pos_permission('voucher.apply') then raise exception 'INSUFFICIENT_PERMISSION'; end if;$guard$;
begin
  definition:=pg_get_functiondef('public.evaluate_order_discounts(uuid,text)'::regprocedure);
  if position(voucher_guard in definition)=0 then
    raise exception 'Unexpected discount evaluator definition; migration requires review';
  end if;
  definition:=replace(definition,'public.evaluate_order_discounts(','public.evaluate_order_discounts_internal(');
  definition:=replace(definition,voucher_guard,'-- Public voucher authorization is enforced by the wrapper.');
  execute definition;

  for target in select oid from pg_proc where pronamespace='public'::regnamespace
    and proname in ('submit_pos_order','complete_pos_payment')
    and prosrc like '%public.evaluate_order_discounts(%'
  loop
    definition:=pg_get_functiondef(target.oid);
    definition:=replace(definition,'public.evaluate_order_discounts(','public.evaluate_order_discounts_internal(');
    execute definition;
    patched:=patched+1;
  end loop;
  if patched<2 then raise exception 'Expected submit/payment pricing call sites were not found'; end if;
end $patch$;

revoke all on function public.evaluate_order_discounts_internal(uuid,text) from public,anon,authenticated,service_role;

create or replace function public.evaluate_order_discounts(p_order_id uuid,p_voucher_code text default null)
returns jsonb language plpgsql security definer set search_path=public as $$
begin
  perform public.require_terminal_staff_session();
  if not public.has_pos_permission('voucher.apply') then
    raise exception using errcode='42501', message='INSUFFICIENT_PERMISSION';
  end if;
  return public.evaluate_order_discounts_internal(p_order_id,p_voucher_code);
end $$;
revoke all on function public.evaluate_order_discounts(uuid,text) from public,anon;
grant execute on function public.evaluate_order_discounts(uuid,text) to authenticated;

notify pgrst,'reload schema';
commit;
