begin;

-- A tracked inventory row makes stock authoritative for this branch.  Draft
-- checks are advisory with respect to other unpaid orders; the existing sale
-- settlement trigger still serializes the final deduction and prevents oversell.
create function public.assert_pos_order_stock_available(p_order_id uuid) returns void
language plpgsql security definer set search_path=public as $$
declare sale public.orders%rowtype; line record; balance numeric;
begin
 select * into sale from public.orders where id=p_order_id;
 if not found then raise exception 'ORDER_NOT_FOUND'; end if;
 for line in
  select product_id,sum(quantity) as required_quantity from public.order_items
  where order_id=p_order_id and item_status<>'VOIDED' group by product_id order by product_id
 loop
  select stock_on_hand into balance from public.inventory_items
  where company_id=sale.company_id and branch_id=sale.branch_id and product_id=line.product_id;
  if found and balance<line.required_quantity then raise exception 'INSUFFICIENT_STOCK'; end if;
 end loop;
end $$;
revoke all on function public.assert_pos_order_stock_available(uuid) from public,anon,authenticated;

-- A draft retains its commercial snapshot until the cashier changes it.  A
-- changed menu price must be reviewed before the draft can be submitted.
create function public.assert_pos_draft_menu_prices_current(p_order_id uuid) returns void
language plpgsql security definer set search_path=public as $$
declare sale public.orders%rowtype; line public.order_items%rowtype; resolved jsonb; selected record;
begin
 select * into sale from public.orders where id=p_order_id;
 if not found then raise exception 'ORDER_NOT_FOUND'; end if;
 for line in select * from public.order_items where order_id=p_order_id and item_status='DRAFT' loop
  resolved:=public.resolve_branch_product(line.product_id,sale.branch_id);
  if line.base_unit_price is distinct from (resolved->>'price')::numeric then
   raise exception 'MENU_PRICE_CHANGED';
  end if;
  for selected in
   select oio.unit_price as snapshot_price,coalesce(bpo.price_override,po.price_adjustment) as current_price
   from public.order_item_options oio
   join public.product_options po on po.id=oio.product_option_id
   left join public.branch_product_options bpo on bpo.product_option_id=po.id and bpo.branch_id=sale.branch_id
   where oio.order_item_id=line.id
  loop
   if selected.snapshot_price is distinct from selected.current_price then raise exception 'MENU_PRICE_CHANGED'; end if;
  end loop;
 end loop;
end $$;
revoke all on function public.assert_pos_draft_menu_prices_current(uuid) from public,anon,authenticated;

do $patch$ declare definition text; begin
 select pg_get_functiondef('public.replace_pos_draft_items(uuid,jsonb,bigint)'::regprocedure) into definition;
 if position(' ord:=public.recalculate_pos_order(ord.id);' in definition)=0 then raise exception 'DRAFT_STOCK_PATCH_TARGET_NOT_FOUND'; end if;
 definition:=replace(definition,' ord:=public.recalculate_pos_order(ord.id);',
  ' perform public.assert_pos_order_stock_available(ord.id); ord:=public.recalculate_pos_order(ord.id);');
 execute definition;
 select pg_get_functiondef('public.submit_pos_order(uuid,text)'::regprocedure) into definition;
 if position(' select array_agg(id order by created_at) into submitted' in definition)=0 then raise exception 'SUBMIT_MENU_PATCH_TARGET_NOT_FOUND'; end if;
 definition:=replace(definition,' select array_agg(id order by created_at) into submitted',
  ' perform public.assert_pos_draft_menu_prices_current(ord.id); perform public.assert_pos_order_stock_available(ord.id); select array_agg(id order by created_at) into submitted');
 execute definition;
end $patch$;

-- The old one-shot worker used company prices and tax constants.  Use the
-- same draft/submit path as the current POS UI in one database transaction.
create or replace function public.place_order(
 p_items jsonb,p_payment_method text,p_dining_mode text,p_table_id text default null,p_idempotency_key text default null
) returns jsonb language plpgsql security definer set search_path=public as $$
declare s public.terminal_staff_sessions; key text; table_id uuid; fingerprint text;
 sale public.orders%rowtype; draft jsonb; submitted jsonb; pending_payment public.payments%rowtype;
begin
 s:=public.require_terminal_staff_session();
 if not public.has_pos_permission('order.create') or not public.has_pos_permission('order.edit') or not public.has_pos_permission('order.submit')
 then raise exception 'INSUFFICIENT_PERMISSION' using errcode='42501'; end if;
 if p_dining_mode not in ('dine-in','takeaway') then raise exception 'INVALID_DINING_MODE'; end if;
 if upper(coalesce(p_payment_method,'')) not in ('CASH','CARD','QR','EWALLET') then raise exception 'UNSUPPORTED_PAYMENT_METHOD'; end if;
 if p_items is null or jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items) not between 1 and 100 then raise exception 'INVALID_ORDER_ITEMS'; end if;
 begin table_id:=nullif(btrim(coalesce(p_table_id,'')),'')::uuid;
 exception when invalid_text_representation then raise exception 'INVALID_TABLE_ID'; end;
 if (p_dining_mode='dine-in' and table_id is null) or (p_dining_mode='takeaway' and table_id is not null) then raise exception 'INVALID_TABLE_ID'; end if;
 key:=nullif(left(btrim(coalesce(p_idempotency_key,'')),128),'');
 if key is null then raise exception 'IDEMPOTENCY_KEY_REQUIRED'; end if;
 fingerprint:=md5(p_items::text||'|'||upper(p_payment_method)||'|'||p_dining_mode||'|'||coalesce(table_id::text,''));
 perform pg_advisory_xact_lock(hashtextextended(s.staff_id::text||':'||key,0));
 select * into sale from public.orders where created_by_staff_id=s.staff_id and idempotency_key=key for update;
 if found then
  if sale.company_id<>s.company_id or sale.branch_id<>s.branch_id or sale.idempotency_fingerprint is distinct from fingerprint
  then raise exception 'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST'; end if;
 else
  draft:=public.create_pos_draft(p_dining_mode,table_id,key);
  update public.orders set idempotency_fingerprint=fingerprint where id=(draft->>'id')::uuid;
  perform public.replace_pos_draft_items((draft->>'id')::uuid,p_items,0);
  submitted:=public.submit_pos_order((draft->>'id')::uuid,'initial:'||md5(key));
  select * into sale from public.orders where id=(draft->>'id')::uuid;
  update public.payments set payment_method=upper(p_payment_method),amount=sale.total
  where order_id=sale.id and status='PENDING';
 end if;
 select * into pending_payment from public.payments where order_id=sale.id order by created_at desc limit 1;
 return jsonb_build_object('id',sale.id,'order_number',sale.order_number,'subtotal',sale.subtotal,
  'tax',sale.tax,'service_charge',sale.service_charge,'discount',sale.discount,'total',sale.total,
  'status',sale.status,'payment_status',sale.payment_status,'dining_mode',sale.dining_mode,
  'table_id',sale.restaurant_table_id,'payment_id',pending_payment.id,'created_at',sale.created_at,
  'batch_id',coalesce((submitted->>'batchId')::uuid,(select id from public.order_item_batches where order_id=sale.id order by batch_no limit 1)));
end $$;
revoke all on function public.place_order(jsonb,text,text,text,text) from public,anon;
grant execute on function public.place_order(jsonb,text,text,text,text) to authenticated;

-- No current client uses the legacy append RPC.  It lacks branch pricing and
-- scope checks, so stop direct access until it is rebuilt on the draft path.
revoke execute on function public.append_pos_order_items(uuid,jsonb,text) from authenticated;
notify pgrst,'reload schema';
commit;
