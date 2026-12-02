begin;

-- Calculate the actual promotions selected for this order without writing any
-- adjustments. Preview and checkout use the same priority and stacking rules.
create or replace function public.pos_order_applicable_promotions(
  p_order public.orders, p_at timestamptz, p_local_time timestamp, p_has_manual boolean
) returns table(promotion public.promotions, eligible_subtotal numeric, discount_amount numeric)
language plpgsql stable set search_path=public as $$
declare
  candidate public.promotions;
  selected boolean := false;
  buy_target public.promotion_targets; get_target public.promotion_targets;
  buy_qty numeric; get_qty numeric; free_qty numeric; eligible_quantity numeric;
begin
  for candidate in
    select p.* from public.promotions p
    where p.company_id=p_order.company_id and p.status='ACTIVE'
      and (p.starts_at is null or p.starts_at<=p_at) and (p.ends_at is null or p.ends_at>p_at)
      and (p.branch_id is null or p.branch_id=p_order.branch_id)
      and (p.order_type is null or p.order_type=p_order.order_type)
      and (coalesce(cardinality(p.days_of_week),0)=0 or extract(dow from p_local_time)::smallint=any(p.days_of_week))
      and (p.start_time is null or p.start_time<=p_local_time::time)
      and (p.end_time is null or p_local_time::time<p.end_time)
      and (p.usage_limit is null or p.usage_count<p.usage_limit)
    order by p.priority desc,p.created_at,p.id
  loop
    exit when selected and (candidate.exclusive or not candidate.stackable_with_promotions);
    continue when p_has_manual and not candidate.stackable_with_manual_discount;

    if candidate.promotion_type='BUY_X_GET_Y' then
      select * into buy_target from public.promotion_targets where promotion_id=candidate.id and target_type='BUY_PRODUCT';
      select * into get_target from public.promotion_targets where promotion_id=candidate.id and target_type='GET_PRODUCT';
      continue when buy_target.id is null or get_target.id is null;
      select coalesce(sum(quantity) filter(where product_id=buy_target.product_id),0),coalesce(sum(quantity) filter(where product_id=get_target.product_id),0),coalesce(sum(line_subtotal),0),coalesce(sum(quantity),0)
      into buy_qty,get_qty,eligible_subtotal,eligible_quantity from public.order_items where order_id=p_order.id and item_status<>'VOIDED';
      continue when eligible_subtotal<candidate.minimum_spend or eligible_quantity<candidate.minimum_quantity;
      free_qty:=case when buy_target.product_id=get_target.product_id then floor(buy_qty/(buy_target.required_quantity+get_target.required_quantity))*get_target.required_quantity
        else least(get_qty,floor(buy_qty/buy_target.required_quantity)*get_target.required_quantity) end;
      -- Discount the cheapest eligible units; the customer must add the free items.
      with priced as (select id,quantity,line_subtotal/nullif(quantity,0) unit_price from public.order_items where order_id=p_order.id and product_id=get_target.product_id and item_status<>'VOIDED'),
      ranked as (select *,coalesce(sum(quantity) over(order by unit_price,id rows between unbounded preceding and 1 preceding),0) prior_quantity from priced)
      select round(coalesce(sum(unit_price*greatest(0,least(quantity,free_qty-prior_quantity))),0),2) into discount_amount from ranked;
    else
    select coalesce(sum(i.line_subtotal),0),coalesce(sum(i.quantity),0) into eligible_subtotal,eligible_quantity
    from public.order_items i left join public.products product on product.id=i.product_id
    where i.order_id=p_order.id and i.item_status<>'VOIDED'
      and (not exists(select 1 from public.promotion_targets t where t.promotion_id=candidate.id)
        or exists(select 1 from public.promotion_targets t where t.promotion_id=candidate.id
          and (t.target_type='ORDER' or (t.target_type='PRODUCT' and t.product_id=i.product_id)
            or (t.target_type='CATEGORY' and t.category_id=product.category_id))));
    continue when eligible_subtotal<candidate.minimum_spend or eligible_quantity<candidate.minimum_quantity;

    discount_amount := case when candidate.promotion_type in
      ('PERCENTAGE_DISCOUNT','ITEM_PERCENTAGE_DISCOUNT','CATEGORY_PERCENTAGE_DISCOUNT','HAPPY_HOUR')
      then round(eligible_subtotal*candidate.discount_value/100,2)
      else least(eligible_subtotal,candidate.discount_value) end;
    end if;
    discount_amount := least(discount_amount,coalesce(candidate.max_discount,discount_amount));
    continue when discount_amount<=0;

    promotion := candidate;
    return next;
    selected := true;
    exit when candidate.exclusive or not candidate.stackable_with_promotions;
  end loop;
end $$;
revoke all on function public.pos_order_applicable_promotions(public.orders,timestamptz,timestamp,boolean)
  from public,anon,authenticated,service_role;


commit;
