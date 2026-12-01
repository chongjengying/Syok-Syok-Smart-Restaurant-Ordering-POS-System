begin;

-- Historical non-cash sales may predate the confirmation guard. The current
-- refund and void RPCs do not contact a provider, so they cannot represent a
-- completed external reversal. Mixed-tender refunds are held as well until
-- the system can allocate and verify each reversal.
create function public.require_trusted_noncash_reversal()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'refunds' then
    if new.status = 'COMPLETED' and (tg_op = 'INSERT' or old.status is distinct from 'COMPLETED')
       and exists (select 1 from public.payments p where p.order_id = new.order_id
         and p.status in ('PAID','REFUNDED') and p.payment_method <> 'CASH') then
      raise exception 'TRUSTED_PAYMENT_REVERSAL_REQUIRED';
    end if;
  elsif exists (select 1 from public.payments p where p.id = new.payment_id
    and p.order_id = new.order_id and p.payment_method <> 'CASH') then
    raise exception 'TRUSTED_PAYMENT_REVERSAL_REQUIRED';
  end if;
  return new;
end;
$$;
revoke all on function public.require_trusted_noncash_reversal() from public, anon, authenticated;

create trigger a_trusted_noncash_refund
before insert or update of status on public.refunds
for each row execute function public.require_trusted_noncash_reversal();
create trigger a_trusted_noncash_void
before insert on public.payment_voids
for each row execute function public.require_trusted_noncash_reversal();

commit;
