begin;
-- PostgREST normally accepts an unexpired JWT even after Auth deletes its
-- session on logout or password change. Check the server-side session before
-- processing authenticated Data API requests, including anonymous device
-- identities. Service and anon API keys retain their existing behavior.
create function public.require_live_data_api_session() returns void
language plpgsql security definer set search_path=public,auth as $$
declare session_key uuid;
begin
 if current_setting('role',true) <> 'authenticated' then return; end if;
 begin
  session_key:=nullif(auth.jwt()->>'session_id','')::uuid;
 exception when invalid_text_representation then
  raise exception 'SESSION_EXPIRED_OR_REVOKED' using errcode='42501';
 end;
 if auth.uid() is null or session_key is null or not exists(
  select 1 from auth.sessions s where s.id=session_key and s.user_id=auth.uid()
   and (s.not_after is null or s.not_after>now())
 ) then raise exception 'SESSION_EXPIRED_OR_REVOKED' using errcode='42501'; end if;
end $$;
revoke all on function public.require_live_data_api_session() from public;
grant execute on function public.require_live_data_api_session() to anon,authenticated,service_role;

do $$
declare existing text;
begin
 select split_part(setting,'=',2) into existing from pg_roles r,
  lateral unnest(coalesce(r.rolconfig,'{}'::text[])) setting
  where r.rolname='authenticator' and setting like 'pgrst.db_pre_request=%';
 if existing is not null and existing<>'public.require_live_data_api_session' then
  raise exception 'EXISTING_POSTGREST_PRE_REQUEST_REQUIRES_RECONCILIATION';
 end if;
 if exists(select 1 from pg_db_role_setting rs cross join lateral unnest(rs.setconfig) setting
  where rs.setrole=(select oid from pg_roles where rolname='authenticator')
    and setting like 'pgrst.db_pre_request=%'
    and split_part(setting,'=',2)<>'public.require_live_data_api_session') then
  raise exception 'EXISTING_POSTGREST_PRE_REQUEST_REQUIRES_RECONCILIATION';
 end if;
end $$;
alter role authenticator set pgrst.db_pre_request = 'public.require_live_data_api_session';
notify pgrst, 'reload config';
commit;
