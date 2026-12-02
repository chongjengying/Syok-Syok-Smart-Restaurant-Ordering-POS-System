begin;
-- Temporary PINs may establish an identity only to replace that PIN; they do
-- not grant POS permissions or permit normal terminal operations.
do $$
declare d text; n text;
begin
 select pg_get_functiondef('public.require_terminal_staff_session()'::regprocedure) into d;
 n:=replace(d,'  select * into t from public.pos_terminals where id=s.terminal_id;',
  '  if not exists(select 1 from public.staff_pin_credentials_v2 pc where pc.staff_id=s.staff_record_id and pc.status=''ACTIVE'') then raise exception ''PIN_CHANGE_REQUIRED''; end if;'||E'\n  select * into t from public.pos_terminals where id=s.terminal_id;');
 if n=d then raise exception 'PIN_SESSION_GUARD_NOT_APPLIED'; end if; execute n;
 select pg_get_functiondef('public.get_my_permissions()'::regprocedure) into d;
 n:=replace(d,'join public.staff st on st.id=(ctx.session).staff_record_id and st.active',
  'join public.staff st on st.id=(ctx.session).staff_record_id and st.active and exists(select 1 from public.staff_pin_credentials_v2 pc where pc.staff_id=st.id and pc.status=''ACTIVE'')');
 if n=d then raise exception 'PIN_PERMISSION_GUARD_NOT_APPLIED'; end if; execute n;
 select pg_get_functiondef('public.set_authenticated_terminal_staff_pin(uuid,text)'::regprocedure) into d;
 n:=replace(d,'  s:=public.require_terminal_staff_session();', $guard$
  s:=public.current_terminal_staff_session();
  if s.id is null then raise exception 'ACTIVE_STAFF_SESSION_REQUIRED'; end if;
  perform public.assert_branch_operational(s.branch_id,s.company_id);
  if not exists(select 1 from public.pos_terminals t where t.id=s.terminal_id and t.terminal_type in ('CASHIER','WAITER','BAR','SELF_SERVICE')) then raise exception 'POS_TERMINAL_REQUIRED'; end if;$guard$);
 if n=d then raise exception 'PIN_SETUP_SESSION_GUARD_NOT_APPLIED'; end if; execute n;
end $$;
commit;
