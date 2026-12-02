begin;

-- The existing flag has no approval transaction or approver evidence. Do not
-- silently treat the current operator's role as approval; block application
-- and redemption until an authenticated approval flow is implemented.
do $patch$
declare definition text; target text;
begin
  definition:=pg_get_functiondef('public.evaluate_order_discounts_internal(uuid,text)'::regprocedure);
  target:='   if not found then raise exception ''VOUCHER_NOT_FOUND''; end if;';
  if position(target in definition)=0 then raise exception 'VOUCHER_APPROVAL_EVALUATOR_TARGET_MISSING'; end if;
  execute replace(definition,target,target||E'\n   if v.requires_manager_approval then raise exception ''VOUCHER_APPROVAL_REQUIRED''; end if;');

  definition:=pg_get_functiondef('public.finalize_order_voucher_redemption()'::regprocedure);
  target:='  select * into v from public.vouchers where id=new.voucher_id for update;';
  if position(target in definition)=0 then raise exception 'VOUCHER_APPROVAL_FINALIZE_TARGET_MISSING'; end if;
  execute replace(definition,target,target||E'\n  if v.id is not null and v.requires_manager_approval then raise exception ''VOUCHER_APPROVAL_REQUIRED''; end if;');

  definition:=pg_get_functiondef('public.validate_voucher(text,numeric,text)'::regprocedure);
  target:=' if not found then raise exception ''DISCOUNT_NOT_FOUND_OR_FORBIDDEN'' using errcode=''42501''; end if;';
  if position(target in definition)=0 then raise exception 'VOUCHER_APPROVAL_VALIDATION_TARGET_MISSING'; end if;
  execute replace(definition,target,target||E'\n if v.requires_manager_approval then raise exception ''VOUCHER_APPROVAL_REQUIRED''; end if;');

  definition:=pg_get_functiondef('public.apply_voucher_to_order(uuid,text)'::regprocedure);
  target:='''VOUCHER_ROLE_FORBIDDEN'',''VOUCHER_TIME_NOT_ALLOWED''';
  if position(target in definition)=0 then raise exception 'VOUCHER_APPROVAL_ERROR_TARGET_MISSING'; end if;
  execute replace(definition,target,'''VOUCHER_APPROVAL_REQUIRED'','||target);

  definition:=pg_get_functiondef('public.get_order_vouchers(uuid,text)'::regprocedure);
  target:='when not public.voucher_role_allowed(v.id) then ''ROLE_NOT_ALLOWED''';
  if position(target in definition)=0 then raise exception 'VOUCHER_APPROVAL_LIST_TARGET_MISSING'; end if;
  definition:=replace(definition,target,'when v.requires_manager_approval then ''APPROVAL_UNAVAILABLE'' '||target);
  target:='when ''ROLE_NOT_ALLOWED'' then ''Staff role not allowed''';
  if position(target in definition)=0 then raise exception 'VOUCHER_APPROVAL_LABEL_TARGET_MISSING'; end if;
  execute replace(definition,target,'when ''APPROVAL_UNAVAILABLE'' then ''Manager approval unavailable'' '||target);

  definition:=pg_get_functiondef('public.get_available_vouchers(uuid,text)'::regprocedure);
  target:='and public.voucher_role_allowed(v.id) and public.voucher_time_allowed(v.id,o.branch_id)';
  if position(target in definition)=0 then raise exception 'VOUCHER_APPROVAL_AVAILABLE_TARGET_MISSING'; end if;
  execute replace(definition,target,'and not v.requires_manager_approval '||target);
end $patch$;

notify pgrst,'reload schema';
commit;
