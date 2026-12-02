begin;

alter table public.order_item_options add column product_option_group_id uuid;
update public.order_item_options snapshot set product_option_group_id=option_row.option_group_id
from public.product_options option_row
where option_row.id=snapshot.product_option_id and snapshot.product_option_group_id is null;
alter table public.order_item_options add constraint order_item_option_group_fk
 foreign key(product_option_group_id) references public.product_option_groups(id) on delete restrict;
alter table public.order_item_options add constraint order_item_option_snapshot_amounts
 check(quantity between 1 and 99 and unit_price>=0 and total_price=round(unit_price*quantity,2)) not valid;

create function public.guard_order_item_option_group() returns trigger
language plpgsql security definer set search_path=public as $$
declare configured_group uuid; configured_product uuid; line_product uuid; line_status text;
begin
 if new.product_option_id is null then
  if new.product_option_group_id is not null then raise exception 'INVALID_OPTION_GROUP'; end if;
  return new;
 end if;
 select option_row.option_group_id,group_row.product_id into configured_group,configured_product
 from public.product_options option_row join public.product_option_groups group_row on group_row.id=option_row.option_group_id
 where option_row.id=new.product_option_id;
 select product_id,item_status into line_product,line_status from public.order_items where id=new.order_item_id;
 if configured_group is null or line_product is null or configured_product<>line_product then raise exception 'OPTION_PRODUCT_MISMATCH'; end if;
 if new.product_option_group_id is not null and new.product_option_group_id<>configured_group then raise exception 'INVALID_OPTION_GROUP'; end if;
 if tg_op='UPDATE' and line_status<>'DRAFT' and to_jsonb(new) is distinct from to_jsonb(old) then raise exception 'SUBMITTED_OPTION_IMMUTABLE'; end if;
 new.product_option_group_id:=configured_group;
 return new;
end $$;
create trigger guard_order_item_option_group before insert or update on public.order_item_options
 for each row execute function public.guard_order_item_option_group();
revoke all on function public.guard_order_item_option_group() from public,anon,authenticated;

create function public.guard_referenced_option_group_change() returns trigger
language plpgsql set search_path=public as $$
begin
 if new.option_group_id is distinct from old.option_group_id
 and exists(select 1 from public.order_item_options where product_option_id=old.id)
 then raise exception 'OPTION_GROUP_IMMUTABLE_AFTER_ORDER'; end if;
 return new;
end $$;
create trigger guard_referenced_option_group_change before update of option_group_id on public.product_options
 for each row execute function public.guard_referenced_option_group_change();
revoke all on function public.guard_referenced_option_group_change() from public,anon,authenticated;

-- Receipts are immutable snapshots. Add identities and modifier quantity to
-- future receipts without rewriting historical receipts.
do $patch$ declare definition text; begin
 select pg_get_functiondef('public.issue_paid_order_receipt()'::regprocedure) into definition;
 if position($old$'groupName',x.option_group_name,'name',x.option_name,'unitPrice',x.unit_price,'totalPrice',x.total_price$old$ in definition)=0
 then raise exception 'RECEIPT_MODIFIER_SNAPSHOT_PATCH_TARGET_NOT_FOUND'; end if;
 definition:=replace(definition,
  $old$'groupName',x.option_group_name,'name',x.option_name,'unitPrice',x.unit_price,'totalPrice',x.total_price$old$,
  $new$'groupId',x.product_option_group_id,'groupName',x.option_group_name,'optionId',x.product_option_id,'name',x.option_name,'quantity',x.quantity,'unitPrice',x.unit_price,'totalPrice',x.total_price$new$);
 execute definition;
end $patch$;

notify pgrst,'reload schema';
commit;
