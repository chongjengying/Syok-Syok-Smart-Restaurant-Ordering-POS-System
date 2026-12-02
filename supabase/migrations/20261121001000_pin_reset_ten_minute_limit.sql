begin;

-- Serialize through the existing actor and staff row locks. Count both actor
-- and target activity so changing administrators cannot bypass the limit.
do $$
declare definition text; updated text;
begin
  select pg_get_functiondef('public.admin_reset_staff_pin(uuid)'::regprocedure) into definition;
  updated := replace(definition,
    $old$(select count(*) from public.audit_logs where actor_id=auth.uid()
   and action in ('STAFF_PIN_RESET_REQUIRED','STAFF_PIN_RESET_DENIED') and created_at>now()-interval '5 minutes')>=5
   or exists(select 1 from public.staff_pin_credentials_v2 where staff_id=target.id and changed_at>now()-interval '60 seconds')$old$,
    $new$(select count(*) from public.audit_logs where actor_id=auth.uid()
   and action in ('STAFF_PIN_RESET_REQUIRED','STAFF_PIN_RESET_DENIED') and created_at>now()-interval '10 minutes')>=5
   or (select count(*) from public.audit_logs where entity_type='STAFF' and entity_id=target.id
   and action in ('STAFF_PIN_RESET_REQUIRED','STAFF_PIN_RESET_DENIED') and created_at>now()-interval '10 minutes')>=5$new$);
  if updated = definition then
    if position($marker$created_at>now()-interval '10 minutes'$marker$ in definition)>0
       and position($marker$entity_id=target.id$marker$ in definition)>0 then return; end if;
    raise exception 'PIN_RESET_LIMIT_GUARD_NOT_APPLIED';
  end if;
  execute updated;
end $$;

commit;
