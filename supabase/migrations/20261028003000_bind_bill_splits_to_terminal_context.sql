begin;

-- Preserve the existing split arithmetic and row locks, using the canonical
-- authenticated terminal/person context instead of the legacy Auth profile.
do $patch$
declare definition text;
  old_actor text:=$actor$select p.role_name into role_name from public.profiles p where p.id = caller_id and p.status = 'ACTIVE';
  if coalesce(role_name, '') not in ('ADMIN', 'MANAGER', 'CASHIER') then raise exception 'INSUFFICIENT_PERMISSION'; end if;$actor$;
  old_order text:='select * into ord from public.orders where id = p_order_id for update;';
  old_status text:=$status$update public.orders set payment_status = 'PARTIALLY_PAID' where id = ord.id;$status$;
begin
  definition:=pg_get_functiondef('public.create_pos_bill_split(uuid,text,integer,jsonb)'::regprocedure);
  if position(old_actor in definition)=0 or position(old_order in definition)=0 or position(old_status in definition)=0
    or position('caller_id uuid := auth.uid();' in definition)=0
  then raise exception 'Unexpected bill split definition; migration requires review'; end if;
  definition:=replace(definition,'caller_id uuid := auth.uid();','caller_id uuid; session_context public.terminal_staff_sessions;');
  definition:=replace(definition,old_actor,$replacement$
  session_context:=public.require_terminal_staff_session();
  if not public.has_pos_permission('payment.create') or not public.has_pos_permission('payment.view')
    or not public.has_pos_permission('order.view') then
    raise exception using errcode='42501', message='INSUFFICIENT_PERMISSION';
  end if;
  caller_id:=session_context.staff_id;
  $replacement$);
  definition:=replace(definition,old_order,$replacement$
  select * into ord from public.orders
  where id=p_order_id and company_id=session_context.company_id
    and branch_id=session_context.branch_id and public.can_access_branch(branch_id)
  for update;
  $replacement$);
  -- The existing bill trigger already derives UNPAID/PARTIALLY_PAID/PAID from
  -- actual collected amounts. Creating shares is not itself a payment.
  definition:=replace(definition,old_status,$replacement$
  perform public.write_pos_audit('ORDER_BILLS_SPLIT','ORDER',ord.id,null,
    jsonb_build_object('mode',normalized_mode,'billCount',(select count(*) from public.order_bills where order_id=ord.id)));
  $replacement$);
  execute definition;
end $patch$;

-- Tighten existing finance-read policies with explicit tenant/outlet scope.
alter policy active_staff_read_order_bills on public.order_bills
using (
  public.current_pos_role() in ('ADMIN','MANAGER','CASHIER')
  and public.has_pos_permission('payment.view')
  and exists(select 1 from public.orders o where o.id=order_bills.order_id
    and o.company_id=public.current_user_company_id() and public.can_access_branch(o.branch_id))
);
alter policy active_staff_read_order_bill_items on public.order_bill_items
using (
  public.current_pos_role() in ('ADMIN','MANAGER','CASHIER')
  and public.has_pos_permission('payment.view')
  and exists(select 1 from public.order_bills b join public.orders o on o.id=b.order_id
    where b.id=order_bill_items.bill_id and o.company_id=public.current_user_company_id()
      and public.can_access_branch(o.branch_id))
);

notify pgrst,'reload schema';
commit;
