begin;

-- The current non-cash flows only record cashier assertions; no trusted
-- provider confirmation is bound to a payment. Fail closed at the table so
-- all existing RPC entry points share the same transactional boundary.
create function public.require_trusted_noncash_payment_confirmation()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.status = 'PAID' and new.payment_method <> 'CASH' then
    if tg_op = 'INSERT' then
      raise exception 'TRUSTED_PAYMENT_CONFIRMATION_REQUIRED';
    elsif old.status is distinct from 'PAID'
       or old.payment_method is distinct from new.payment_method then
      raise exception 'TRUSTED_PAYMENT_CONFIRMATION_REQUIRED';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.require_trusted_noncash_payment_confirmation() from public, anon, authenticated;
create trigger require_trusted_noncash_payment_confirmation
before insert or update on public.payments
for each row execute function public.require_trusted_noncash_payment_confirmation();

commit;
