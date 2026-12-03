begin;
-- Keep sorting and pagination together on the server, with the same tenant/permission guards.
create or replace function public.list_inventory(p_branch_id uuid,p_search text,p_low_stock_only boolean,p_limit integer,p_offset integer,p_sort_by text,p_sort_direction text)
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare company uuid; result jsonb; total bigint;
begin
 if not public.has_pos_permission('inventory.view') then raise exception 'INSUFFICIENT_PERMISSION' using errcode='42501'; end if;
 company:=public.require_inventory_branch(p_branch_id);
 if p_sort_by is null or p_sort_by not in ('priority','product_name','product_code','stock_on_hand','updated_at')
 or p_sort_direction is null or p_sort_direction not in ('asc','desc') then
  raise exception 'INVALID_INVENTORY_SORT';
 end if;
 select count(*) into total from public.inventory_items i join public.products p on p.id=i.product_id and p.company_id=company
 where i.company_id=company and i.branch_id=p_branch_id
 and (coalesce(p_search,'')='' or strpos(lower(p.product_name),lower(p_search))>0 or strpos(lower(p.product_code),lower(p_search))>0)
 and (not coalesce(p_low_stock_only,false) or i.stock_on_hand<=i.reorder_level);
 select coalesce(jsonb_agg(to_jsonb(x)),'[]') into result from (
  select i.*,p.product_code,p.product_name from public.inventory_items i join public.products p on p.id=i.product_id and p.company_id=company
  where i.company_id=company and i.branch_id=p_branch_id
  and (coalesce(p_search,'')='' or strpos(lower(p.product_name),lower(p_search))>0 or strpos(lower(p.product_code),lower(p_search))>0)
  and (not coalesce(p_low_stock_only,false) or i.stock_on_hand<=i.reorder_level)
  order by
   case when p_sort_by='priority' then (i.stock_on_hand<=i.reorder_level)::int end desc,
   case when p_sort_by='product_name' and p_sort_direction='asc' then lower(p.product_name) end asc,
   case when p_sort_by='product_name' and p_sort_direction='desc' then lower(p.product_name) end desc,
   case when p_sort_by='product_code' and p_sort_direction='asc' then p.product_code end asc,
   case when p_sort_by='product_code' and p_sort_direction='desc' then p.product_code end desc,
   case when p_sort_by='stock_on_hand' and p_sort_direction='asc' then i.stock_on_hand end asc,
   case when p_sort_by='stock_on_hand' and p_sort_direction='desc' then i.stock_on_hand end desc,
   case when p_sort_by='updated_at' and p_sort_direction='asc' then i.updated_at end asc,
   case when p_sort_by='updated_at' and p_sort_direction='desc' then i.updated_at end desc,
   lower(p.product_name),i.id
  limit least(greatest(coalesce(p_limit,25),1),100) offset greatest(coalesce(p_offset,0),0)
 ) x;
 return jsonb_build_object('rows',result,'total',total);
end $$;

revoke all on function public.list_inventory(uuid,text,boolean,integer,integer,text,text) from public,anon;
grant execute on function public.list_inventory(uuid,text,boolean,integer,integer,text,text) to authenticated;
notify pgrst,'reload schema';
commit;
