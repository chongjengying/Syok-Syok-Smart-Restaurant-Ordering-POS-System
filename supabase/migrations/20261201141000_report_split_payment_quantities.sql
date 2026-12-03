begin;

-- Keep report authorization, RLS mode, payment windows and monetary formulas.
-- A split tender has several payment rows but must not multiply sold items.
do $migration$
declare definition text; revised text; start_at integer; stop_at integer;
  old_staff text := '(select coalesce(sum(item.quantity),0) from public.orders o join public.payments pay on pay.order_id=o.id and pay.status=''PAID'' and pay.paid_at>=from_at and pay.paid_at<to_at join public.order_items item on item.order_id=o.id and item.item_status<>''VOIDED'' where o.user_id=staff.id) items_sold';
  new_staff text := '(select coalesce(sum(item.quantity),0) from public.orders o join public.order_items item on item.order_id=o.id and item.item_status<>''VOIDED'' where o.user_id=staff.id and exists(select 1 from public.payments pay where pay.order_id=o.id and pay.status=''PAID'' and pay.paid_at>=from_at and pay.paid_at<to_at)) items_sold';
begin
  select pg_get_functiondef('public.get_staff_sales_report_v1(date,date)'::regprocedure) into definition;
  if position(old_staff in definition)=0 then raise exception 'STAFF_QUANTITY_REPORT_FRAGMENT_NOT_FOUND'; end if;
  execute replace(definition,old_staff,new_staff);

  select pg_get_functiondef('public.get_pos_report_v1(text,date,date)'::regprocedure) into definition;
  start_at:=position('  elsif report_id = ''hourly-sales'' then' in definition);
  stop_at:=position('  elsif report_id = ''kitchen-performance'' then' in definition);
  if start_at=0 or stop_at<=start_at then raise exception 'HOURLY_QUANTITY_REPORT_FRAGMENT_NOT_FOUND'; end if;
  revised:=overlay(definition placing $hourly$
  elsif report_id = 'hourly-sales' then
    select coalesce(jsonb_agg(to_jsonb(item) order by item.business_date,item.hour_start),'[]'::jsonb)
    into rows from (
      select (payment.paid_at at time zone 'Asia/Kuala_Lumpur')::date business_date,
        date_trunc('hour',payment.paid_at at time zone 'Asia/Kuala_Lumpur') hour_start,
        to_char(date_trunc('hour',payment.paid_at at time zone 'Asia/Kuala_Lumpur'),'HH24:MI') || ' - ' ||
          to_char(date_trunc('hour',payment.paid_at at time zone 'Asia/Kuala_Lumpur') + interval '1 hour','HH24:MI') hour_slot,
        count(distinct payment.order_id) order_count,
        null::bigint guest_count,
        coalesce(sum(case when payment.order_payment_ordinal=1 then items.quantity else 0 end),0) quantity_sold,
        sum(payment.amount) net_sales,
        round(sum(payment.amount)/nullif(count(distinct payment.order_id),0),2) average_order_value
      from (
        select p.*,row_number() over (
          partition by p.order_id,date_trunc('hour',p.paid_at at time zone 'Asia/Kuala_Lumpur')
          order by p.paid_at,p.id
        ) order_payment_ordinal
        from public.payments p
        where p.status='PAID' and p.paid_at>=from_at and p.paid_at<to_at
      ) payment
      left join lateral (
        select sum(order_item.quantity) quantity from public.order_items order_item
        where order_item.order_id=payment.order_id and order_item.item_status<>'VOIDED'
      ) items on true
      group by 1,2
    ) item;
    return rows;
$hourly$ from start_at for stop_at-start_at);
  execute revised;
end $migration$;

commit;
