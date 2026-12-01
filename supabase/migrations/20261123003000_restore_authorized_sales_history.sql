begin;

-- Kitchen queue access alone is limited to active tickets. An administrator
-- with finance or order-management permission also needs completed sales in
-- their own company and authorized outlets.
create or replace function public.can_read_pos_order(p_order_id uuid)
returns boolean language sql stable security definer set search_path=public as $$
  select exists(
    select 1 from public.orders o
    where o.id=p_order_id
      and public.can_access_branch(o.branch_id)
      and public.has_pos_permission('order.view')
      and (
        not public.has_pos_permission('order.kitchen.manage')
        or (
          o.company_id=public.current_user_company_id()
          and (public.has_pos_permission('payment.view') or public.has_pos_permission('order.manage'))
        )
        or o.status in ('CONFIRMED','PREPARING','READY')
        or exists(
          select 1 from public.order_items i
          where i.order_id=o.id and i.item_status in ('SUBMITTED','PREPARING','READY')
        )
      )
  );
$$;

notify pgrst,'reload schema';
commit;
