\set ON_ERROR_STOP on
\set keep_takeaway_transaction true
\ir test-takeaway-order-local.sql

-- Reuse the isolated company/outlet/device/PIN fixture. No shared outlet writes.
-- The sale is priced and settled by the real POS RPCs; only its payment time and
-- the refund event are seeded to exercise an otherwise empty reporting window.
do $$
declare s public.terminal_staff_sessions; product uuid; t uuid; draft jsonb; ord public.orders;
begin
 s:=public.current_terminal_staff_session();
 insert into public.role_permissions(role_id,permission_id)
 select staff.role_id,p.id from public.staff staff cross join public.permissions p
 where staff.id=s.staff_record_id and p.code in ('dashboard.view','report.view','payment.refund') on conflict do nothing;
 insert into public.products(category_id,company_id,branch_id,product_name,sell_price,cost_price,status,is_available)
 select category_id,s.company_id,s.branch_id,'QA receipts fixture',9.90,3,true,true
 from public.products where id=current_setting('app.test_product_id')::uuid returning id into product;
 insert into public.restaurant_tables(branch_id,table_number,capacity,status,is_active)
 values(s.branch_id,'QA-'||left(gen_random_uuid()::text,8),2,'AVAILABLE',true) returning id into t;
 draft:=public.create_pos_draft('dine-in',t,gen_random_uuid()::text);
 perform public.replace_pos_draft_items((draft->>'id')::uuid,jsonb_build_array(jsonb_build_object('productId',product,'quantity',1,'optionIds','[]'::jsonb)),0);
 perform public.submit_pos_order((draft->>'id')::uuid,gen_random_uuid()::text);
 select * into strict ord from public.orders where id=(draft->>'id')::uuid;
 if ord.subtotal<>9.90 or ord.discount<>0 or ord.tax<>0.59 or ord.service_charge<>0.99 or ord.total<>11.48 then
  raise exception 'RM9.90 + RM0.59 + RM0.99 fixture pricing changed';
 end if;
 perform public.complete_pos_payment(ord.id,'CASH',ord.total,gen_random_uuid()::text,null,null,ord.total);
 update public.payments set paid_at='2001-01-01 12:00:00+08' where order_id=ord.id;
 perform set_config('app.review_sale_id',ord.id::text,true);
 raise notice 'VERIFIED PASS: actual POS pricing and cash settlement: 9.90 + 0.59 + 0.99 = 11.48';
end $$;
set local role authenticated;
do $$
declare dashboard jsonb; report jsonb;
begin
 dashboard:=public.get_admin_dashboard('2001-01-01','2001-01-01');
 report:=public.get_pos_report_summary_v1('daily-sales','2001-01-01','2001-01-01');
 if (dashboard#>>'{sales,netSales}')::numeric is distinct from 11.48
  or (report->>'netSales')::numeric is distinct from 9.90
  or (report->>'totalCollected')::numeric is distinct from 11.48 then raise exception 'Net sales/receipts definition mismatch'; end if;
 raise notice 'VERIFIED PASS: dashboard receipts 11.48, report net sales 9.90, report collected 11.48';
end $$;
reset role;
do $$
declare ord public.orders; pay public.payments;
begin
 select * into strict ord from public.orders where id=current_setting('app.review_sale_id')::uuid;
 select * into strict pay from public.payments where order_id=ord.id and status='PAID';
 insert into public.refunds(refund_number,order_id,payment_id,requested_by,amount,reason,status,idempotency_key,request_fingerprint,refunded_at,branch_id,refund_type)
 values('QA-'||gen_random_uuid()::text,ord.id,pay.id,ord.user_id,3,'Reporting date fixture','COMPLETED',gen_random_uuid()::text,'reporting-fixture','2001-01-02 00:00:00+08',ord.branch_id,'PARTIAL');
end $$;
set local role authenticated;
do $$
declare day1 jsonb; day2 jsonb; both_days jsonb; report jsonb;
begin
 day1:=public.get_admin_dashboard('2001-01-01','2001-01-01');
 day2:=public.get_admin_dashboard('2001-01-02','2001-01-02');
 both_days:=public.get_admin_dashboard('2001-01-01','2001-01-02');
 report:=public.get_pos_report_summary_v1('daily-sales','2001-01-01','2001-01-02');
 if (day1#>>'{sales,netSales}')::numeric is distinct from 11.48
  or (day2#>>'{sales,netSales}')::numeric is distinct from -3
  or (both_days#>>'{sales,netSales}')::numeric is distinct from 8.48
  or (report->>'totalCollected')::numeric is distinct from 8.48 then raise exception 'Refund date attribution changed'; end if;
 raise notice 'VERIFIED PASS: Malaysia midnight refund: sale day 11.48, refund day -3.00, combined 8.48';
end $$;
reset role;
rollback;
