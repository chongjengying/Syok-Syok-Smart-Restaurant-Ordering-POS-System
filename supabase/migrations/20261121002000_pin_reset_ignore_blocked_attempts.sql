begin;

-- A denied, already rate-limited retry is audited but cannot extend the limit.
-- Permission denials and successful resets still count for actor and target.
do $$
declare definition text; updated text;
begin
  select pg_get_functiondef('public.admin_reset_staff_pin(uuid)'::regprocedure) into definition;
  updated := replace(definition,
    $old$and action in ('STAFF_PIN_RESET_REQUIRED','STAFF_PIN_RESET_DENIED') and created_at>now()-interval '10 minutes'$old$,
    $new$and action in ('STAFF_PIN_RESET_REQUIRED','STAFF_PIN_RESET_DENIED') and (action <> 'STAFF_PIN_RESET_DENIED' or reason is distinct from 'PIN_RESET_RATE_LIMITED') and created_at>now()-interval '10 minutes'$new$);
  if updated = definition then
    if position($marker$reason is distinct from 'PIN_RESET_RATE_LIMITED'$marker$ in definition)>0 then return; end if;
    raise exception 'PIN_RESET_RETRY_GUARD_NOT_APPLIED';
  end if;
  if (length(definition)-length(replace(definition,$old$and action in ('STAFF_PIN_RESET_REQUIRED','STAFF_PIN_RESET_DENIED') and created_at>now()-interval '10 minutes'$old$,''))) / length($old$and action in ('STAFF_PIN_RESET_REQUIRED','STAFF_PIN_RESET_DENIED') and created_at>now()-interval '10 minutes'$old$) <> 2 then
    raise exception 'PIN_RESET_RETRY_GUARD_COUNT_UNEXPECTED';
  end if;
  execute updated;
end $$;

commit;
