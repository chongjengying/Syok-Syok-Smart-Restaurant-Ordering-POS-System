begin;

-- Calculate the actual promotions selected for this order without writing any
-- adjustments. Preview and checkout use the same priority and stacking rules.
create function public.pos_order_applicable_promotions(
  p_order public.orders, p_at timestamptz, p_local_time timestamp, p_has_manual boolean
) returns table(promotion public.promotions, eligible_subtotal numeric, discount_amount numeric)
language plpgsql stable set search_path=public as $$
declare
  candidate public.promotions;
  selected boolean := false;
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

    select coalesce(sum(i.line_subtotal),0) into eligible_subtotal
    from public.order_items i left join public.products product on product.id=i.product_id
    where i.order_id=p_order.id and i.item_status<>'VOIDED'
      and (not exists(select 1 from public.promotion_targets t where t.promotion_id=candidate.id)
        or exists(select 1 from public.promotion_targets t where t.promotion_id=candidate.id
          and (t.target_type='ORDER' or (t.target_type='PRODUCT' and t.product_id=i.product_id)
            or (t.target_type='CATEGORY' and t.category_id=product.category_id))));
    continue when eligible_subtotal<candidate.minimum_spend;

    discount_amount := case when candidate.promotion_type in
      ('PERCENTAGE_DISCOUNT','ITEM_PERCENTAGE_DISCOUNT','CATEGORY_PERCENTAGE_DISCOUNT','HAPPY_HOUR')
      then round(eligible_subtotal*candidate.discount_value/100,2)
      else least(eligible_subtotal,candidate.discount_value) end;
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

create function public.pos_order_voucher_eligibility(
  p_order public.orders, p_voucher public.vouchers, p_at timestamptz, p_local_time timestamp,
  p_has_manual boolean, p_has_promotion boolean, p_promotion_blocks_voucher boolean
) returns table(error_code text, eligible_subtotal numeric, discount_amount numeric)
language plpgsql stable set search_path=public as $$
begin
  error_code := case
    when p_voucher.company_id is distinct from p_order.company_id then 'VOUCHER_NOT_FOUND'
    when p_order.payment_status='PAID' or p_order.status in ('COMPLETED','CANCELLED','REFUNDED') then 'ORDER_NOT_EDITABLE'
    when p_voucher.requires_manager_approval then 'VOUCHER_APPROVAL_REQUIRED'
    when not public.voucher_role_allowed(p_voucher.id) then 'VOUCHER_ROLE_FORBIDDEN'
    when p_voucher.status<>'ACTIVE' then 'VOUCHER_INACTIVE'
    when p_at<p_voucher.starts_at then 'VOUCHER_NOT_ACTIVE_YET'
    when p_at>=p_voucher.expires_at then 'VOUCHER_EXPIRED'
    when p_voucher.branch_id is not null and p_voucher.branch_id<>p_order.branch_id then 'VOUCHER_BRANCH'
    when p_voucher.order_type is not null and p_voucher.order_type<>p_order.order_type then 'VOUCHER_ORDER_TYPE'
    when p_voucher.usage_limit is not null and p_voucher.usage_count>=p_voucher.usage_limit then 'VOUCHER_USAGE_LIMIT'
    when coalesce(cardinality(p_voucher.valid_days),0)>0
      and not (extract(dow from p_local_time)::smallint=any(p_voucher.valid_days)) then 'VOUCHER_DAY_NOT_ALLOWED'
    when p_local_time::time<p_voucher.valid_time_from or p_local_time::time>=p_voucher.valid_time_until then 'VOUCHER_TIME_NOT_ALLOWED'
    when (p_has_promotion and (not p_voucher.stackable_with_promotions or p_promotion_blocks_voucher))
      or (p_has_manual and not p_voucher.stackable_with_manual_discount) then 'VOUCHER_STACKING_CONFLICT'
  end;

  if error_code is null then
    select coalesce(sum(i.line_subtotal),0) into eligible_subtotal
    from public.order_items i left join public.products product on product.id=i.product_id
    where i.order_id=p_order.id and i.item_status<>'VOIDED'
      and ((coalesce(cardinality(p_voucher.eligible_product_ids),0)=0 and coalesce(cardinality(p_voucher.eligible_category_ids),0)=0)
        or i.product_id=any(p_voucher.eligible_product_ids) or product.category_id=any(p_voucher.eligible_category_ids));
    discount_amount := case when p_voucher.voucher_type='PERCENTAGE'
      then round(eligible_subtotal*p_voucher.value/100,2) else least(eligible_subtotal,p_voucher.value) end;
    discount_amount := least(discount_amount,coalesce(p_voucher.max_discount,discount_amount));
    error_code := case when eligible_subtotal<p_voucher.min_spend then 'VOUCHER_MINIMUM_SPEND'
      when discount_amount<=0 then 'VOUCHER_NO_ELIGIBLE_ITEMS' end;
  end if;
  return next;
end $$;
revoke all on function public.pos_order_voucher_eligibility(public.orders,public.vouchers,timestamptz,timestamp,boolean,boolean,boolean)
  from public,anon,authenticated,service_role;

create or replace function public.evaluate_order_discounts_internal(p_order_id uuid,p_voucher_code text default null)
returns jsonb language plpgsql security definer set search_path=public as $$
declare
  staff_session public.terminal_staff_sessions;
  current_order public.orders;
  voucher public.vouchers;
  promotion public.promotions;
  offer record;
  eligibility record;
  effective_at timestamptz;
  branch_time timestamp;
  has_manual boolean;
  promotion_blocks_voucher boolean := false;
  applied_promotions jsonb := '[]';
  voucher_code text := nullif(upper(btrim(coalesce(p_voucher_code,''))),'');
begin
  staff_session := public.require_terminal_staff_session();
  select * into current_order from public.orders where id=p_order_id for update;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;
  if current_order.company_id<>staff_session.company_id or current_order.branch_id<>staff_session.branch_id then
    raise exception 'ORDER_BRANCH_MISMATCH';
  end if;
  if current_order.payment_status='PAID' or current_order.status in ('COMPLETED','CANCELLED','REFUNDED') then
    raise exception 'ORDER_NOT_EDITABLE';
  end if;

  effective_at := clock_timestamp();
  select effective_at at time zone coalesce(b.timezone,'Asia/Kuala_Lumpur') into branch_time
  from public.branches b where b.id=current_order.branch_id;
  has_manual := exists(select 1 from public.order_adjustments a where a.order_id=p_order_id and a.kind='MANUAL' and a.status='APPLIED');

  delete from public.order_adjustments where order_id=p_order_id and status='APPLIED' and kind in ('PROMOTION','VOUCHER');
  for offer in select * from public.pos_order_applicable_promotions(current_order,effective_at,branch_time,has_manual) loop
    promotion := offer.promotion;
    insert into public.order_adjustments(order_id,kind,promotion_id,label,amount,created_by,requested_by_staff_id,status,discount_type,discount_value,snapshot)
    values(p_order_id,'PROMOTION',promotion.id,promotion.name,offer.discount_amount,staff_session.staff_id,staff_session.staff_id,
      'APPLIED',promotion.promotion_type,promotion.discount_value,jsonb_build_object('promotionId',promotion.id,'name',promotion.name,
        'branchId',current_order.branch_id,'eligibleSubtotal',offer.eligible_subtotal,'actualAmount',offer.discount_amount,'evaluatedAt',effective_at));
    applied_promotions := applied_promotions || jsonb_build_array(jsonb_build_object('promotionId',promotion.id,'name',promotion.name,'discount',offer.discount_amount));
    promotion_blocks_voucher := promotion_blocks_voucher or not promotion.stackable_with_vouchers;
  end loop;

  if voucher_code is not null then
    select * into voucher from public.vouchers where company_id=current_order.company_id and code=voucher_code for update;
    if not found then raise exception 'VOUCHER_NOT_FOUND'; end if;
    select * into eligibility from public.pos_order_voucher_eligibility(current_order,voucher,effective_at,branch_time,
      has_manual,jsonb_array_length(applied_promotions)>0,promotion_blocks_voucher);
    if eligibility.error_code='VOUCHER_ROLE_FORBIDDEN' then
      raise exception 'VOUCHER_ROLE_FORBIDDEN' using errcode='42501';
    elsif eligibility.error_code is not null then
      raise exception using message=eligibility.error_code;
    end if;
    insert into public.order_adjustments(order_id,kind,voucher_id,label,amount,created_by,requested_by_staff_id,status,discount_type,discount_value,snapshot)
    values(p_order_id,'VOUCHER',voucher.id,voucher.code,eligibility.discount_amount,staff_session.staff_id,staff_session.staff_id,
      'APPLIED',voucher.voucher_type,voucher.value,jsonb_build_object('voucherId',voucher.id,'code',voucher.code,
        'branchId',current_order.branch_id,'eligibleSubtotal',eligibility.eligible_subtotal,'actualAmount',eligibility.discount_amount,'evaluatedAt',effective_at));
  end if;

  update public.orders set voucher_id=voucher.id,adjustment_metadata=jsonb_build_object('promotions',applied_promotions,'voucher',voucher_code),
    discount=round((select coalesce(sum(a.amount),0) from public.order_adjustments a where a.order_id=p_order_id and a.status='APPLIED'),2)
  where id=p_order_id;
  perform public.recalculate_pos_order(p_order_id);
  perform public.write_pos_audit('DISCOUNTS_VALIDATED','ORDER',p_order_id,null,jsonb_build_object('voucherCode',voucher_code,'promotions',applied_promotions));
  return (select jsonb_build_object('ok',true,'orderId',o.id,'subtotal',o.subtotal,'discount',o.discount,'tax',o.tax,
    'serviceCharge',o.service_charge,'total',o.total,'adjustments',coalesce((select jsonb_agg(jsonb_build_object('kind',a.kind,
      'label',a.label,'amount',a.amount,'sourceId',coalesce(a.voucher_id,a.promotion_id)) order by a.created_at)
      from public.order_adjustments a where a.order_id=o.id and a.status='APPLIED'),'[]'::jsonb))
    from public.orders o where o.id=p_order_id);
end $$;
revoke all on function public.evaluate_order_discounts_internal(uuid,text) from public,anon,authenticated,service_role;

create or replace function public.get_order_vouchers(p_order_id uuid,p_search text default null)
returns jsonb language plpgsql security definer set search_path=public as $$
declare
  current_order public.orders;
  effective_at timestamptz := clock_timestamp();
  branch_time timestamp;
  has_manual boolean;
  has_promotion boolean;
  promotion_blocks_voucher boolean;
begin
  if not public.has_pos_permission('voucher.apply') then raise exception 'INSUFFICIENT_PERMISSION'; end if;
  select * into current_order from public.orders
    where id=p_order_id and company_id=public.current_user_company_id() and public.can_access_branch(branch_id);
  if not found then raise exception 'ORDER_NOT_FOUND' using errcode='42501'; end if;

  select effective_at at time zone coalesce(b.timezone,'Asia/Kuala_Lumpur') into branch_time
  from public.branches b where b.id=current_order.branch_id;
  has_manual := exists(select 1 from public.order_adjustments a where a.order_id=p_order_id and a.kind='MANUAL' and a.status='APPLIED');
  select count(*)>0,coalesce(bool_or(not (offer.promotion).stackable_with_vouchers),false)
    into has_promotion,promotion_blocks_voucher
    from public.pos_order_applicable_promotions(current_order,effective_at,branch_time,has_manual) offer;

  return coalesce((select jsonb_agg(jsonb_build_object('id',v.id,'code',v.code,'name',v.name,'description',v.description,
    'customer_description',v.customer_description,'voucher_type',v.voucher_type,'value',v.value,'min_spend',v.min_spend,
    'max_discount',v.max_discount,'starts_at',v.starts_at,'expires_at',v.expires_at,'status',reason.status,'statusLabel',reason.label)
    order by v.status='ACTIVE' desc,v.expires_at)
    from public.vouchers v
    cross join lateral public.pos_order_voucher_eligibility(current_order,v,effective_at,branch_time,has_manual,has_promotion,promotion_blocks_voucher) e
    join (values
      ('AVAILABLE','AVAILABLE','Available'),
      ('VOUCHER_INACTIVE','DISABLED','Disabled'),
      ('VOUCHER_NOT_ACTIVE_YET','NOT_STARTED','Not started'),
      ('VOUCHER_EXPIRED','EXPIRED','Expired'),
      ('VOUCHER_APPROVAL_REQUIRED','APPROVAL_UNAVAILABLE','Manager approval unavailable'),
      ('VOUCHER_ROLE_FORBIDDEN','ROLE_NOT_ALLOWED','Staff role not allowed'),
      ('VOUCHER_DAY_NOT_ALLOWED','TIME_NOT_ALLOWED','Not available today'),
      ('VOUCHER_TIME_NOT_ALLOWED','TIME_NOT_ALLOWED','Not available at this time'),
      ('VOUCHER_USAGE_LIMIT','USAGE_LIMIT_REACHED','Usage limit reached'),
      ('VOUCHER_MINIMUM_SPEND','MINIMUM_SPEND_NOT_REACHED','Eligible items do not meet the minimum spend'),
      ('VOUCHER_ORDER_TYPE','ORDER_TYPE_NOT_ALLOWED','Order type not allowed'),
      ('VOUCHER_STACKING_CONFLICT','STACKING_CONFLICT','Cannot be combined with the current promotion or manual discount'),
      ('VOUCHER_NO_ELIGIBLE_ITEMS','NO_ELIGIBLE_ITEMS','No eligible items in this order'),
      ('ORDER_NOT_EDITABLE','ORDER_NOT_EDITABLE','This order can no longer be changed')
    ) reason(code,status,label) on reason.code=coalesce(e.error_code,'AVAILABLE')
    where v.company_id=current_order.company_id and (v.branch_id is null or v.branch_id=current_order.branch_id)
      and (p_search is null or v.code ilike '%'||p_search||'%' or v.name ilike '%'||p_search||'%')),'[]'::jsonb);
end $$;

create or replace function public.get_available_vouchers(p_order_id uuid,p_search text default null)
returns jsonb language plpgsql security definer set search_path=public as $$
declare catalog jsonb;
begin
  catalog := public.get_order_vouchers(p_order_id,p_search);
  return coalesce((select jsonb_agg(to_jsonb(v)-'usage_count' order by v.expires_at)
    from jsonb_array_elements(catalog) entry join public.vouchers v on v.id=(entry->>'id')::uuid
    where entry->>'status'='AVAILABLE'),'[]'::jsonb);
end $$;

notify pgrst,'reload schema';
commit;
