begin;

-- Kitchen-only roles receive fulfillment data through this narrow RPC.
-- Existing order, item and payment RLS policies remain unchanged.
create function public.get_pos_kitchen_queue(p_page integer default 1, p_page_size integer default 25)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  company uuid := public.current_user_company_id();
  branch uuid := coalesce((public.current_terminal_staff_session()).branch_id,
    (select branch_id from public.profiles where id=auth.uid()));
  page integer := greatest(coalesce(p_page,1),1);
  page_size integer := least(greatest(coalesce(p_page_size,25),1),100);
  rows jsonb;
  total bigint;
begin
  if not public.is_active_pos_user() or company is null or branch is null
    or not public.can_access_branch(branch)
    or not (public.has_pos_permission('order.kitchen.manage') or public.has_pos_permission('order.view'))
  then raise exception using errcode='42501', message='INSUFFICIENT_PERMISSION'; end if;

  select count(*) into total from public.orders o
  where o.company_id=company and o.branch_id=branch
    and o.payment_status in ('UNPAID','PARTIALLY_PAID','PAID')
    and o.status in ('CONFIRMED','PREPARING','READY','SERVED','COMPLETED')
    and exists(select 1 from public.order_item_batches b where b.order_id=o.id and b.status in ('PENDING','RECEIVED','ACKNOWLEDGED','PREPARING','READY','FAILED'))
    and exists(select 1 from public.order_items i where i.order_id=o.id and i.item_status in ('SUBMITTED','PREPARING','READY'));

  select coalesce(jsonb_agg(q.payload order by q.created_at,q.id),'[]'::jsonb) into rows from (
    select o.id,o.created_at,jsonb_build_object(
      'id',o.id,'order_number',o.order_number,'status',o.status,'payment_status',o.payment_status,
      'dining_mode',o.dining_mode,'created_at',o.created_at,'kitchen_started_at',o.kitchen_started_at,
      'takeaway_packaging',o.takeaway_packaging,
      'restaurant_tables',(select jsonb_build_object('table_number',t.table_number) from public.restaurant_tables t where t.id=o.restaurant_table_id),
      'order_item_batches',coalesce((select jsonb_agg(jsonb_build_object(
        'id',b.id,'order_id',b.order_id,'batch_no',b.batch_no,'batch_number',b.batch_number,
        'status',b.status,'created_at',b.created_at,'started_at',b.started_at
      ) order by b.batch_no) from public.order_item_batches b where b.order_id=o.id and b.status in ('PENDING','RECEIVED','ACKNOWLEDGED','PREPARING','READY','FAILED')),'[]'::jsonb),
      'order_items',coalesce((select jsonb_agg(jsonb_build_object(
        'id',i.id,'batch_id',i.batch_id,'product_id',i.product_id,'product_name_snapshot',i.product_name_snapshot,
        'quantity',i.quantity,'special_request',i.special_request,'sent_at',i.sent_at,
        'service_mode',i.service_mode,'item_status',i.item_status,
        'order_item_options',coalesce((select jsonb_agg(jsonb_build_object(
          'id',opt.id,'option_group_name',opt.option_group_name,'option_name',opt.option_name
        )) from public.order_item_options opt where opt.order_item_id=i.id),'[]'::jsonb)
      ) order by i.created_at,i.id) from public.order_items i where i.order_id=o.id and i.item_status in ('SUBMITTED','PREPARING','READY')),'[]'::jsonb)
    ) as payload
    from public.orders o
    where o.company_id=company and o.branch_id=branch
      and o.payment_status in ('UNPAID','PARTIALLY_PAID','PAID')
      and o.status in ('CONFIRMED','PREPARING','READY','SERVED','COMPLETED')
      and exists(select 1 from public.order_item_batches b where b.order_id=o.id and b.status in ('PENDING','RECEIVED','ACKNOWLEDGED','PREPARING','READY','FAILED'))
      and exists(select 1 from public.order_items i where i.order_id=o.id and i.item_status in ('SUBMITTED','PREPARING','READY'))
    order by o.created_at,o.id limit page_size offset ((page-1)::bigint*page_size)
  ) q;
  return jsonb_build_object('rows',rows,'total',total,'page',page,'pageSize',page_size);
end $$;
revoke all on function public.get_pos_kitchen_queue(integer,integer) from public,anon;
grant execute on function public.get_pos_kitchen_queue(integer,integer) to authenticated;

notify pgrst,'reload schema';
commit;
