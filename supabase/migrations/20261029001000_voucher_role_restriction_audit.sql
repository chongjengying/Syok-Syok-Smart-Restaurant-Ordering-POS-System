begin;

create function public.audit_voucher_role_restriction() returns trigger
language plpgsql security definer set search_path=public as $$
begin
  if tg_op='INSERT' and cardinality(new.allowed_role_ids)=0 then return new; end if;
  perform public.write_pos_audit_diff('VOUCHER_ROLE_RESTRICTION_UPDATED','VOUCHER',new.id,null,
    case when tg_op='UPDATE' then jsonb_build_object('allowedRoleIds',old.allowed_role_ids) else null end,
    jsonb_build_object('allowedRoleIds',new.allowed_role_ids),
    jsonb_build_object('companyId',new.company_id,'branchId',new.branch_id,'voucherCode',new.code));
  return new;
end $$;
create trigger voucher_role_restriction_audit after insert or update of allowed_role_ids on public.vouchers
for each row execute function public.audit_voucher_role_restriction();
revoke all on function public.audit_voucher_role_restriction() from public,anon,authenticated;

commit;
