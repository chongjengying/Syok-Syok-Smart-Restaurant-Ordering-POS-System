begin;

-- The adjustment's creator references Auth, while its legacy requester
-- references profiles. Keep the actual PIN staff and terminal session in the
-- adjustment snapshot and append-only audit for both generations of staff.
do $patch$
declare
  definition text := pg_get_functiondef('public.evaluate_order_discounts_internal(uuid,text)'::regprocedure);
  previous_actor text := 'staff_session.staff_id,staff_session.staff_id';
  snapshot_end text := $snapshot$'evaluatedAt',effective_at));$snapshot$;
  insert_context text := $sql$  select legacy.id into legacy_requester
  from public.terminal_staff_sessions s
  left join public.staff st on st.id=coalesce(s.staff_record_id,s.staff_id) and st.company_id=s.company_id
  left join public.profiles legacy on legacy.id=coalesce(st.legacy_profile_id,s.staff_id) and legacy.company_id=s.company_id
  where s.id=staff_session.id;
  staff_context := jsonb_build_object('companyId',staff_session.company_id,'branchId',staff_session.branch_id,
    'terminalId',staff_session.terminal_id,'staffSessionId',staff_session.id,
    'staffId',coalesce(staff_session.staff_record_id,staff_session.staff_id));$sql$;
begin
  if (length(definition)-length(replace(definition,previous_actor,'')))/length(previous_actor)<>2
    or (length(definition)-length(replace(definition,snapshot_end,'')))/length(snapshot_end)<>2
    or position('  effective_at timestamptz;' in definition)=0
    or position('  effective_at := clock_timestamp();' in definition)=0
    or position($audit$jsonb_build_object('voucherCode',voucher_code,'promotions',applied_promotions)$audit$ in definition)=0 then
    raise exception 'DISCOUNT_STAFF_ATTRIBUTION_TARGET_MISSING';
  end if;

  definition := replace(definition,'  effective_at timestamptz;',E'  legacy_requester uuid;\n  staff_context jsonb;\n  effective_at timestamptz;');
  definition := replace(definition,'  effective_at := clock_timestamp();',insert_context || E'\n\n  effective_at := clock_timestamp();');
  definition := replace(definition,previous_actor,'auth.uid(),legacy_requester');
  definition := replace(definition,snapshot_end,$snapshot$'evaluatedAt',effective_at) || staff_context);$snapshot$);
  definition := replace(definition,$audit$jsonb_build_object('voucherCode',voucher_code,'promotions',applied_promotions)$audit$,
    $audit$jsonb_build_object('voucherCode',voucher_code,'promotions',applied_promotions) || staff_context$audit$);
  execute definition;
end $patch$;

notify pgrst,'reload schema';
commit;
