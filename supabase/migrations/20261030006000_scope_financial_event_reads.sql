begin;

-- Reconciliation permission alone does not identify a tenant. Unmatched
-- events have no trustworthy tenant and remain visible only to service jobs.
create function public.can_access_financial_order(p_order_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and exists (
    select 1 from public.orders o
    where o.id = p_order_id
      and o.company_id = public.current_user_company_id()
      and public.can_access_branch(o.branch_id)
  );
$$;
revoke all on function public.can_access_financial_order(uuid) from public, anon;
grant execute on function public.can_access_financial_order(uuid) to authenticated;

drop policy permitted_gateway_events_read on public.payment_gateway_events;
create policy permitted_gateway_events_read on public.payment_gateway_events for select to authenticated
  using (public.has_pos_permission('payment.reconcile') and public.can_access_financial_order(order_id));

create policy payment_void_order_scope on public.payment_voids as restrictive for select to authenticated
  using (public.can_access_financial_order(order_id) and exists (
    select 1 from public.payments p
    where p.id = payment_voids.payment_id and p.order_id = payment_voids.order_id
  ));

commit;
