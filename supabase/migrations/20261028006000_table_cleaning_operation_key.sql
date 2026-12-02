begin;

-- Forward repair: distinguish the local idempotency variable from the audit
-- table's operation_key column when PostgreSQL compiles the first invocation.
do $patch$
declare definition text;
begin
  definition:=pg_get_functiondef('public.start_table_cleaning(uuid,text)'::regprocedure);
  if position('operation_key text:=' in definition)=0
    or position('l.operation_key=operation_key' in definition)=0 then
    raise exception 'Unexpected table cleaning key definition; migration requires review';
  end if;
  definition:=replace(definition,'operation_key text:=','cleaning_key text:=');
  definition:=replace(definition,'if operation_key is null','if cleaning_key is null');
  definition:=replace(definition,'||operation_key,0)','||cleaning_key,0)');
  definition:=replace(definition,'l.operation_key=operation_key','l.operation_key=cleaning_key');
  definition:=replace(definition,',''CLEANING'',operation_key,',',''CLEANING'',cleaning_key,');
  execute definition;
end $patch$;

notify pgrst,'reload schema';
commit;
