begin;

-- The BEFORE trigger is authoritative for manual confirmations. Its actor
-- references profiles, so retain the canonical cashier rather than device Auth.
do $patch$
declare definition text;
begin
  definition:=pg_get_functiondef('public.assign_manual_payment_confirmation()'::regprocedure);
  if position('new.confirmed_by := auth.uid();' in definition)=0 then
    raise exception 'Unexpected manual confirmation trigger; migration requires review';
  end if;
  definition:=replace(definition,'new.confirmed_by := auth.uid();',
    'new.confirmed_by := coalesce((public.current_terminal_staff_session()).staff_id,auth.uid());');
  execute definition;
end $patch$;

notify pgrst,'reload schema';
commit;
