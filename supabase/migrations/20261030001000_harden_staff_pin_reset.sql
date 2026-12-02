begin;
-- Reset stays in authenticated administration. Serialize per actor and target,
-- audit denied attempts without exceptions rolling back the audit entry.
create or replace function public.admin_reset_staff_pin(p_staff_id uuid)
returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare caller public.profiles; target public.staff; temporary_pin text; denial text;
begin
 select * into caller from public.profiles where id=auth.uid() and status='ACTIVE' for update;
 if not found then raise exception 'ADMIN_PROFILE_REQUIRED'; end if;
 select * into target from public.staff where id=p_staff_id and company_id=caller.company_id for update;
 if not found or not target.active or not public.has_pos_permission('user.edit') then
  denial:='INSUFFICIENT_PERMISSION';
 elsif not public.can_access_branch(target.branch_id) or exists(
  select 1 from public.staff_branch_assignments a join public.branches b on b.id=a.branch_id
  where a.staff_id=target.legacy_profile_id and b.company_id=target.company_id
    and a.status='ACTIVE' and not public.can_access_branch(a.branch_id)
 ) then denial:='INSUFFICIENT_PERMISSION';
 elsif (select count(*) from public.audit_logs where actor_id=auth.uid()
   and action in ('STAFF_PIN_RESET_REQUIRED','STAFF_PIN_RESET_DENIED') and created_at>now()-interval '5 minutes')>=5
   or exists(select 1 from public.staff_pin_credentials_v2 where staff_id=target.id and changed_at>now()-interval '60 seconds') then
  denial:='PIN_RESET_RATE_LIMITED';
 end if;
 if denial is not null then
  perform public.write_pos_audit('STAFF_PIN_RESET_DENIED','STAFF',p_staff_id,denial,
   jsonb_build_object('status','REJECTED','companyId',caller.company_id,'branchId',target.branch_id,'errorCode',denial));
  return jsonb_build_object('ok',false,'code',denial);
 end if;
 -- Cryptographic random bytes; no secrets in audit records.
 temporary_pin:=lpad(((('x'||encode(gen_random_bytes(4),'hex'))::bit(32)::bigint)%1000000)::text,6,'0');
 insert into public.staff_pin_credentials_v2(staff_id,pin_hash,status,failed_attempts,locked_until,changed_by)
 values(target.id,crypt(temporary_pin,gen_salt('bf',12)),'TEMPORARY_RESET',0,null,auth.uid())
 on conflict(staff_id) do update set pin_hash=excluded.pin_hash,status='TEMPORARY_RESET',failed_attempts=0,
 locked_until=null,changed_at=now(),changed_by=auth.uid();
 update public.terminal_staff_sessions set status='ENDED',ended_at=coalesce(ended_at,now()),updated_at=now()
 where staff_record_id=target.id and status in ('ACTIVE','LOCKED');
 perform public.write_pos_audit('STAFF_PIN_RESET_REQUIRED','STAFF',target.id,null,
  jsonb_build_object('credentialStatus','TEMPORARY_RESET','companyId',target.company_id,'branchId',target.branch_id));
 return jsonb_build_object('ok',true,'staffId',target.id,'staffCode',target.staff_code,'temporaryPin',temporary_pin);
end $$;
revoke all on function public.admin_reset_staff_pin(uuid) from public,anon;
grant execute on function public.admin_reset_staff_pin(uuid) to authenticated;
commit;
