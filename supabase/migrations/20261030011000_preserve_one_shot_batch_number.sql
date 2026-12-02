begin;
do $patch$ declare definition text; begin
 select pg_get_functiondef('public.place_order(jsonb,text,text,text,text)'::regprocedure) into definition;
 if position($old$'batch_id',coalesce((submitted->>'batchId')::uuid,(select id from public.order_item_batches where order_id=sale.id order by batch_no limit 1))$old$ in definition)=0
 then raise exception 'ONE_SHOT_BATCH_PATCH_TARGET_NOT_FOUND'; end if;
 definition:=replace(definition,
  $old$'batch_id',coalesce((submitted->>'batchId')::uuid,(select id from public.order_item_batches where order_id=sale.id order by batch_no limit 1))$old$,
  $new$'batch_id',coalesce((submitted->>'batchId')::uuid,(select id from public.order_item_batches where order_id=sale.id order by batch_no limit 1)),
  'batch_no',coalesce((submitted->>'batchNo')::integer,(select batch_no from public.order_item_batches where order_id=sale.id order by batch_no limit 1))$new$);
 execute definition;
end $patch$;
notify pgrst,'reload schema';
commit;
