begin;

-- Manual QR payments must satisfy the existing confirmation constraint at
-- insertion, before the surrounding payment transaction enriches metadata.
-- The core remains private; its authorized wrapper validates the provider.
do $patch$
declare definition text;
  old_columns text:='idempotency_key, request_fingerprint, split_type';
  old_values text:='''PAID'', now(), normalized_key, fingerprint, ''FULL''';
begin
  definition:=pg_get_functiondef('public.complete_payment(uuid,text,numeric,text,text,text)'::regprocedure);
  if position(old_columns in definition)=0 or position(old_values in definition)=0 then
    raise exception 'Unexpected payment insert definition; migration requires review';
  end if;
  definition:=replace(definition,old_columns,
    'idempotency_key, request_fingerprint, split_type, provider_id, confirmation_mode, confirmed_by, confirmed_at');
  definition:=replace(definition,old_values,$values$
    'PAID', now(), normalized_key, fingerprint, 'FULL',
    case when normalized_method in ('QR','EWALLET') then upper(btrim(p_provider)) end,
    case when normalized_method in ('QR','EWALLET') then 'MANUAL' end,
    case when normalized_method in ('QR','EWALLET') then caller_id end,
    case when normalized_method in ('QR','EWALLET') then clock_timestamp() end
  $values$);
  execute definition;
end $patch$;

notify pgrst,'reload schema';
commit;
