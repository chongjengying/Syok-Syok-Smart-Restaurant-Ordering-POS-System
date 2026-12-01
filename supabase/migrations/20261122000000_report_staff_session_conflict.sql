begin;

create or replace function public.login_terminal_staff(p_staff_id uuid, p_pin text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  t public.pos_terminals;
  reason text;
  verification jsonb;
  staff_session jsonb;
  violated_constraint text;
begin
  select * into t from public.pos_terminals where auth_user_id = auth.uid() for update;
  reason := public.terminal_device_access_reason(t.id);
  if reason is not null then
    return jsonb_build_object('ok', false, 'code', reason);
  end if;

  verification := public.verify_authenticated_terminal_staff_pin(p_staff_id, p_pin);
  if not coalesce((verification->>'ok')::boolean, false) then
    return verification;
  end if;

  begin
    staff_session := public.begin_authenticated_terminal_staff_session(p_staff_id);
  exception when unique_violation then
    get stacked diagnostics violated_constraint = constraint_name;
    if violated_constraint is distinct from 'one_active_staff_terminal_session' then
      raise;
    end if;
    -- The failed insert also rolls back any session changes on this terminal.
    -- Report the conflict only after the device, staff access and PIN passed.
    reason := 'STAFF_ALREADY_ACTIVE_ON_TERMINAL';
    perform public.write_pos_audit('STAFF_PIN_LOGIN_FAILED', 'STAFF', p_staff_id, reason,
      jsonb_build_object('status', 'REJECTED', 'companyId', t.company_id, 'branchId', t.branch_id,
        'terminalId', t.id, 'errorCode', reason));
    return jsonb_build_object('ok', false, 'code', reason);
  end;

  perform public.write_pos_audit_diff('STAFF_LOGIN', 'STAFF_SESSION', (staff_session->>'id')::uuid,
    null, null, staff_session, jsonb_build_object('deviceAssignmentId', staff_session->>'device_assignment_id'));
  return jsonb_build_object('ok', true, 'staffSession', staff_session, 'pinResetRequired', verification->'pinResetRequired');
end $$;

commit;
