begin;

-- Kitchen staff must be able to replace a temporary PIN on their own device.
-- This changes only PIN setup; POS transaction terminal restrictions remain.
do $$
declare definition text; updated text;
begin
  select pg_get_functiondef('public.set_authenticated_terminal_staff_pin(uuid,text)'::regprocedure) into definition;
  updated := replace(definition,
    $old$t.terminal_type in ('CASHIER','WAITER','BAR','SELF_SERVICE')$old$,
    $new$t.terminal_type in ('CASHIER','WAITER','KITCHEN','BAR','SELF_SERVICE')$new$);
  if updated = definition then
    if position($new$t.terminal_type in ('CASHIER','WAITER','KITCHEN','BAR','SELF_SERVICE')$new$ in definition) > 0 then return; end if;
    raise exception 'KITCHEN_PIN_SETUP_GUARD_NOT_APPLIED';
  end if;
  execute updated;
end $$;

commit;
