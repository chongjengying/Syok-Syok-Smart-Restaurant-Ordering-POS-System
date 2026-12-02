begin;
-- Reuse the existing catalogue; keep option identities and sold-order snapshots.
create function public.save_admin_modifier(p_product_id uuid,p_group_id uuid,p_payload jsonb,p_expected_updated_at timestamptz default null)
returns jsonb language plpgsql security definer set search_path=public as $$
declare old_group public.product_option_groups; saved public.product_option_groups; option_row jsonb; option_id uuid; before_state jsonb; after_state jsonb;
begin
 if not public.has_pos_permission('product.edit') or not exists(select 1 from public.products p where p.id=p_product_id and p.company_id=public.current_user_company_id() and (p.branch_id is null or public.can_access_branch(p.branch_id))) then raise exception 'INSUFFICIENT_PERMISSION'; end if;
 perform 1 from public.products where id=p_product_id for update;
 if p_group_id is not null then
  select * into old_group from public.product_option_groups where id=p_group_id and product_id=p_product_id for update;
  if not found then raise exception 'MODIFIER_NOT_FOUND'; end if;
  if p_expected_updated_at is distinct from old_group.updated_at then raise exception 'MODIFIER_CHANGED_REFRESH_REQUIRED'; end if;
  select to_jsonb(old_group)||jsonb_build_object('options',(select coalesce(jsonb_agg(to_jsonb(o)),'[]') from public.product_options o where option_group_id=p_group_id)) into before_state;
 end if;
 if length(btrim(coalesce(p_payload->>'name',''))) not between 1 and 100 or p_payload->>'selection_type' not in ('SINGLE','MULTIPLE')
 or coalesce(jsonb_typeof(p_payload->'options'),'')<>'array' or jsonb_array_length(p_payload->'options') not between 1 and 100
 or (p_payload->>'min_selection')::int<0 or (p_payload->>'max_selection')::int<1
 or (p_payload->>'min_selection')::int>(p_payload->>'max_selection')::int
 or (p_payload->>'selection_type'='SINGLE' and (p_payload->>'max_selection')::int<>1)
 then raise exception 'INVALID_MODIFIER_CONFIGURATION'; end if;
 if (select count(*) from jsonb_array_elements(p_payload->'options') o where coalesce((o->>'is_available')::boolean,true)) < greatest((p_payload->>'min_selection')::int,case when (p_payload->>'is_required')::boolean then 1 else 0 end) then raise exception 'REQUIRED_MODIFIER_NEEDS_AVAILABLE_OPTIONS'; end if;
 if p_group_id is null then
 insert into public.product_option_groups(product_id,name,selection_type,is_required,min_selection,max_selection,sort_order)
 values(p_product_id,btrim(p_payload->>'name'),p_payload->>'selection_type',(p_payload->>'is_required')::boolean,(p_payload->>'min_selection')::int,(p_payload->>'max_selection')::int,coalesce((p_payload->>'sort_order')::int,0)) returning * into saved;
 else
 update public.product_option_groups set name=btrim(p_payload->>'name'),selection_type=p_payload->>'selection_type',is_required=(p_payload->>'is_required')::boolean,min_selection=(p_payload->>'min_selection')::int,max_selection=(p_payload->>'max_selection')::int,sort_order=coalesce((p_payload->>'sort_order')::int,0) where id=p_group_id returning * into saved;
 -- Existing options must be retained; disable them instead of deleting history.
 if exists(select 1 from public.product_options o where option_group_id=p_group_id and not exists(select 1 from jsonb_array_elements(p_payload->'options') x where nullif(x->>'id','')::uuid=o.id)) then raise exception 'RETAIN_EXISTING_OPTIONS'; end if;
 end if;
 for option_row in select * from jsonb_array_elements(p_payload->'options') loop
 if length(btrim(coalesce(option_row->>'name',''))) not between 1 and 100 or (option_row->>'price_adjustment')::numeric<0 or (option_row->>'price_adjustment')::numeric<>round((option_row->>'price_adjustment')::numeric,2) then raise exception 'INVALID_MODIFIER_OPTION'; end if;
 option_id:=nullif(option_row->>'id','')::uuid;
 if option_id is null then
 insert into public.product_options(option_group_id,name,price_adjustment,is_available,sort_order) values(saved.id,btrim(option_row->>'name'),(option_row->>'price_adjustment')::numeric,coalesce((option_row->>'is_available')::boolean,true),coalesce((option_row->>'sort_order')::int,0));
 else
 update public.product_options set name=btrim(option_row->>'name'),price_adjustment=(option_row->>'price_adjustment')::numeric,is_available=coalesce((option_row->>'is_available')::boolean,true),sort_order=coalesce((option_row->>'sort_order')::int,0) where id=option_id and option_group_id=saved.id;
 if not found then raise exception 'MODIFIER_OPTION_NOT_FOUND'; end if;
 end if;
 end loop;
 select to_jsonb(saved)||jsonb_build_object('options',(select jsonb_agg(to_jsonb(o) order by sort_order,id) from public.product_options o where option_group_id=saved.id)) into after_state;
 perform public.write_pos_audit_diff('MODIFIER_SAVED','PRODUCT',p_product_id,'Modifier configuration updated',before_state,after_state);
 return after_state;
end $$;
revoke all on function public.save_admin_modifier(uuid,uuid,jsonb,timestamptz) from public,anon;
grant execute on function public.save_admin_modifier(uuid,uuid,jsonb,timestamptz) to authenticated;
commit;
