begin;

-- A temporary PIN may establish only a setup session. End that session in the
-- same transaction that activates the private PIN, so POS access requires a
-- fresh sign-in with the new PIN even if the client never navigates away.
create or replace function public.set_authenticated_terminal_staff_pin(p_staff_id uuid, p_pin text)
returns void language plpgsql security definer set search_path=public,extensions as $$
declare s public.terminal_staff_sessions; c public.staff_pin_credentials_v2;
begin
  if p_pin !~ '^[0-9]{6}$' or p_pin ~ '^(\d)\1{5}$' or p_pin in ('012345','123456','234567','345678','456789','567890','987654','876543','765432','654321','543210') then raise exception 'INVALID_STAFF_PIN'; end if;
  s:=public.current_terminal_staff_session();
  if s.id is null then raise exception 'ACTIVE_STAFF_SESSION_REQUIRED'; end if;
  perform public.assert_branch_operational(s.branch_id,s.company_id);
  if not exists(select 1 from public.pos_terminals t where t.id=s.terminal_id and t.terminal_type in ('CASHIER','WAITER','BAR','SELF_SERVICE')) then raise exception 'POS_TERMINAL_REQUIRED'; end if;
  if s.staff_record_id is distinct from p_staff_id then raise exception 'STAFF_SESSION_MISMATCH'; end if;
  if exists(select 1 from public.staff_pin_credentials_v2 x where x.staff_id<>p_staff_id and x.status='ACTIVE' and x.pin_hash is not null and x.pin_hash=crypt(p_pin,x.pin_hash)) then raise exception 'STAFF_PIN_ALREADY_IN_USE'; end if;
  select * into c from public.staff_pin_credentials_v2 where staff_id=p_staff_id for update;
  if not found then raise exception 'STAFF_PIN_NOT_FOUND'; end if;
  update public.staff_pin_credentials_v2 set pin_hash=crypt(p_pin,gen_salt('bf',12)),status='ACTIVE',failed_attempts=0,locked_until=null,changed_at=now(),changed_by=auth.uid() where staff_id=p_staff_id;
  perform public.write_pos_audit('STAFF_PIN_CHANGED','STAFF',p_staff_id,null,jsonb_build_object('terminalId',s.terminal_id));
  perform public.finish_terminal_staff_session(true);
end $$;

commit;
