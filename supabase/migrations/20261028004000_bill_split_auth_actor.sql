begin;

-- created_by retains its Auth-user foreign key. PIN staff identities belong in
-- the canonical staff-session audit context, not in an Auth-user column.
do $patch$
declare definition text;
begin
  definition:=pg_get_functiondef('public.create_pos_bill_split(uuid,text,integer,jsonb)'::regprocedure);
  if position('caller_id:=session_context.staff_id;' in definition)=0 then
    raise exception 'Unexpected bill split actor definition; migration requires review';
  end if;
  definition:=replace(definition,'caller_id:=session_context.staff_id;',
    'caller_id:=session_context.actor_auth_user_id;');
  execute definition;
end $patch$;

notify pgrst,'reload schema';
commit;
