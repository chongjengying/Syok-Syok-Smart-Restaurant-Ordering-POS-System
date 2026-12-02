begin;

-- Use terminal-before-code locking for activation, code issuance, and moves.
-- Recheck the code after acquiring the terminal lock in case a move retired it.
do $$
declare definition text; revised text;
begin
  select pg_get_functiondef('public.activate_terminal_with_code(text,text)'::regprocedure) into definition;
  revised := replace(definition, $old$  order by created_at desc
  limit 1
  for update;$old$, $new$  order by created_at desc
  limit 1;$new$);
  if revised = definition then raise exception 'TERMINAL_ACTIVATION_LOOKUP_NOT_FOUND'; end if;
  definition := revised;
  revised := replace(definition,
    $old$  select * into t from public.pos_terminals where id=c.terminal_id for update;$old$,
    $new$  select * into t from public.pos_terminals where id=c.terminal_id for update;
  if not found then raise exception 'INVALID_ACTIVATION_CODE'; end if;
  select ac.* into c from public.terminal_activation_codes ac
  where ac.id=c.id and ac.terminal_id=t.id and ac.used_at is null
    and ac.expires_at>clock_timestamp() and ac.attempts<5
  for update;
  if not found then raise exception 'INVALID_ACTIVATION_CODE'; end if;$new$);
  if revised = definition then raise exception 'TERMINAL_ACTIVATION_LOCK_NOT_FOUND'; end if;
  execute revised;
end $$;

create or replace function public.reassign_pos_terminal(p_terminal_id uuid, p_branch_id uuid)
returns public.pos_terminals
language plpgsql security definer set search_path=public as $$
declare
  t public.pos_terminals;
  previous public.pos_terminals;
  destination public.branches;
begin
  if not public.has_pos_permission('terminal.update') then raise exception 'INSUFFICIENT_PERMISSION'; end if;
  select * into t from public.pos_terminals where id=p_terminal_id for update;
  if not found or t.company_id is distinct from public.current_user_company_id() or not public.can_access_branch(t.branch_id) then
    raise exception 'TERMINAL_NOT_FOUND';
  end if;
  select * into destination from public.branches
  where id=p_branch_id and company_id=t.company_id and status='ACTIVE' for share;
  if not found or not public.can_access_branch(destination.id) then raise exception 'INVALID_BRANCH'; end if;
  if t.branch_id=destination.id then return t; end if;
  if t.status in ('RETIRED','ARCHIVED') then raise exception 'TERMINAL_RETIRED'; end if;
  if exists(select 1 from public.cashier_shifts where terminal_id=t.id and status='OPEN') then
    raise exception 'TERMINAL_HAS_OPEN_SHIFT';
  end if;

  previous := t;
  update public.terminal_device_assignments
  set status='REVOKED', revoked_at=now(), revoked_by=auth.uid(), revoke_reason='TERMINAL_BRANCH_CHANGED'
  where terminal_id=t.id and status='ACTIVE';
  update public.terminal_activation_codes set used_at=now(), display_code=null
  where terminal_id=t.id and used_at is null;
  update public.pos_terminals
  set branch_id=destination.id, status='INACTIVE', registration_status='UNREGISTERED', device_identifier=null,
      auth_user_id=null, authenticated_at=null, registered_at=null, lock_status='UNLOCKED', updated_at=now()
  where id=t.id returning * into t;
  update public.terminal_staff_sessions set status='ENDED', ended_at=coalesce(ended_at,now()), updated_at=now()
  where terminal_id=t.id and status in ('ACTIVE','LOCKED');
  perform public.write_pos_audit_diff('TERMINAL_REASSIGNED', 'TERMINAL', t.id, null,
    to_jsonb(previous)-'device_identifier', to_jsonb(t)-'device_identifier');
  return t;
end $$;

commit;
