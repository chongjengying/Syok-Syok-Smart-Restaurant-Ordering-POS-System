begin;
-- Company editing and changing checkout/receipt settings are separate grants.
do $$
declare definition text; guarded text; marker text:='  requested_rate:=coalesce((p_payload->>''default_tax_rate'')::numeric,previous.default_tax_rate);';
begin
 select pg_get_functiondef('public.save_company(jsonb)'::regprocedure) into definition;
 guarded:=replace(definition,marker,
  '  if p_payload ? ''receipt_configuration'' and p_payload->''receipt_configuration'' is distinct from previous.receipt_configuration and not public.has_pos_permission(''settings.manage'') then raise exception ''INSUFFICIENT_PERMISSION''; end if;' || E'\n' || marker);
 if guarded=definition then raise exception 'COMPANY_RECEIPT_GUARD_NOT_APPLIED'; end if;
 execute guarded;
end $$;
commit;
