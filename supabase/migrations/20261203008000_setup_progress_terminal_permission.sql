begin;
do $migration$
declare definition text;
begin
 select pg_get_functiondef('public.get_branch_setup_progress(uuid)'::regprocedure) into definition;
 if position('t.retired_at is null;' in definition)=0 or position('''staff'',coalesce(staff_ready,false),''terminals'',terminal_rows' in definition)=0 then
   raise exception 'Unexpected branch setup progress function; review required';
 end if;
 definition:=replace(definition,'t.retired_at is null;','t.retired_at is null and public.has_pos_permission(''terminal.view'');');
 definition:=replace(definition,'''staff'',coalesce(staff_ready,false),''terminals'',terminal_rows',
   '''staff'',coalesce(staff_ready,false),''terminal_access'',public.has_pos_permission(''terminal.view''),''terminals'',terminal_rows');
 execute definition;
end $migration$;
commit;
