begin;

-- Global settings are shared by all companies. Company-level administration
-- must not be able to change another tenant's payment or receipt defaults.
do $$
declare signature text; definition text; guarded text;
begin
 foreach signature in array array[
  'public.update_payment_providers(jsonb)',
  'public.update_manual_qr_payment_settings(boolean,text,text)',
  'public.update_manual_qr_payment_settings(boolean,text,text,text,text,boolean)',
  'public.save_system_administration(jsonb,bigint)'
 ] loop
  select pg_get_functiondef(to_regprocedure(signature)) into definition;
  if definition is null then raise exception 'MISSING_CONFIGURATION_FUNCTION: %', signature; end if;
  guarded:=regexp_replace(definition, E'\\mbegin\\M',
   'begin if not public.is_platform_administrator() then raise exception ''PLATFORM_ADMIN_REQUIRED''; end if;', 'i');
  if guarded=definition then raise exception 'CONFIGURATION_GUARD_NOT_APPLIED: %', signature; end if;
  execute guarded;
 end loop;
end $$;

-- Keep the existing branch authorization, revision control and audit path.
-- Reject invalid values before they can enter the effective POS settings.
do $$
declare definition text; guarded text; marker text:='  if requested_timezone not in(select name from pg_timezone_names) then raise exception ''INVALID_TIMEZONE''; end if;';
begin
 select pg_get_functiondef('public.save_branch(uuid,jsonb,bigint)'::regprocedure) into definition;
 guarded:=replace(definition,marker,marker || E'\n' || $guard$
  if nullif(btrim(p_payload->>'currency_code'),'') is not null
     and upper(btrim(p_payload->>'currency_code')) not in ('MYR','SGD','THB') then raise exception 'INVALID_CURRENCY'; end if;
  if nullif(btrim(p_payload->>'tax_rate'),'') is not null then
    begin
      if (p_payload->>'tax_rate')::numeric not between 0 and 100 then raise exception 'INVALID_RATE'; end if;
    exception when invalid_text_representation or numeric_value_out_of_range then raise exception 'INVALID_RATE'; end;
  end if;
  if nullif(btrim(p_payload->>'cash_drawer_float'),'') is not null then
    begin
      if (p_payload->>'cash_drawer_float')::numeric not between 0 and 10000000 then raise exception 'INVALID_CASH_DRAWER_FLOAT'; end if;
    exception when invalid_text_representation or numeric_value_out_of_range then raise exception 'INVALID_CASH_DRAWER_FLOAT'; end;
  end if;
$guard$);
 if guarded=definition then raise exception 'BRANCH_VALIDATION_NOT_APPLIED'; end if;
 execute guarded;
end $$;

do $$
declare definition text; guarded text; marker text:='     or coalesce(p_payload->>''currency_code'','''') !~ ''^[A-Z]{3}$''';
begin
 select pg_get_functiondef('public.save_company(jsonb)'::regprocedure) into definition;
 guarded:=replace(definition,marker,marker || E'\n' || '     or p_payload->>''currency_code'' not in (''MYR'',''SGD'',''THB'')');
 if guarded=definition then raise exception 'COMPANY_CURRENCY_VALIDATION_NOT_APPLIED'; end if;
 execute guarded;
end $$;
commit;
