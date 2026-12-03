-- Align each line total with the independently rounded tax and service amounts.
-- Forward-only function correction. No transaction rows are updated.
-- No table, permission, RLS, numbering or historical-record changes.
begin;
do $patch$
declare definition text; corrected text;
begin
 select pg_get_functiondef('public.apply_order_financial_configuration()'::regprocedure) into definition;
 corrected := replace(definition,
  'line_total=round(greatest(line_subtotal-discount_amount,0)+case when tax_mode_snapshot=''EXCLUSIVE'' then greatest(line_subtotal-discount_amount,0)*tax_rate/100 else 0 end+greatest(line_subtotal-discount_amount,0)*service_charge_rate/100,2)',
  'line_total=round(greatest(line_subtotal-discount_amount,0)+case when tax_mode_snapshot=''EXCLUSIVE'' then round(greatest(line_subtotal-discount_amount,0)*tax_rate/100,2) else 0 end+round(greatest(line_subtotal-discount_amount,0)*service_charge_rate/100,2),2)');
 if corrected=definition then raise exception 'EXPECTED_TAX_ROUNDING_EXPRESSION_NOT_FOUND'; end if;
 execute corrected;
end $patch$;
commit;
