begin;
create function public.validate_admin_promotion(p_id uuid) returns void language plpgsql security definer set search_path=public as $$
declare p public.promotions; buy_count int; get_count int;
begin
 select * into p from public.promotions where id=p_id;
 if not found then return; end if;
 if exists(select 1 from public.promotion_targets t left join public.products x on x.id=t.product_id left join public.categories c on c.id=t.category_id where t.promotion_id=p.id and (coalesce(x.company_id,c.company_id,p.company_id)<>p.company_id)) then raise exception 'PROMOTION_TARGET_OUTSIDE_COMPANY'; end if;
 if p.promotion_type in ('PERCENTAGE_DISCOUNT','ITEM_PERCENTAGE_DISCOUNT','CATEGORY_PERCENTAGE_DISCOUNT','HAPPY_HOUR') and p.discount_value>100 then raise exception 'PERCENTAGE_MUST_NOT_EXCEED_100'; end if;
 if p.start_time is not null and p.end_time is not null and p.start_time>=p.end_time then raise exception 'INVALID_PROMOTION_TIME_WINDOW'; end if;
 if p.status<>'ACTIVE' then return; end if;
 if p.promotion_type in ('ITEM_PERCENTAGE_DISCOUNT','ITEM_FIXED_DISCOUNT') and not exists(select 1 from public.promotion_targets where promotion_id=p.id and target_type='PRODUCT') then raise exception 'PROMOTION_PRODUCT_REQUIRED'; end if;
 if p.promotion_type='CATEGORY_PERCENTAGE_DISCOUNT' and not exists(select 1 from public.promotion_targets where promotion_id=p.id and target_type='CATEGORY') then raise exception 'PROMOTION_CATEGORY_REQUIRED'; end if;
 if p.promotion_type='BUY_X_GET_Y' then
 select count(*) filter(where target_type='BUY_PRODUCT'),count(*) filter(where target_type='GET_PRODUCT') into buy_count,get_count from public.promotion_targets where promotion_id=p.id;
 if buy_count<>1 or get_count<>1 then raise exception 'PROMOTION_BUY_AND_GET_REQUIRED'; end if;
 end if;
end $$;
create function public.check_admin_promotion_configuration() returns trigger language plpgsql security definer set search_path=public as $$
begin
 if tg_table_name='promotions' then perform public.validate_admin_promotion(new.id);
 else perform public.validate_admin_promotion(case when tg_op='DELETE' then old.promotion_id else new.promotion_id end); end if;
 return null;
end $$;
create constraint trigger validate_promotion_configuration after insert or update on public.promotions deferrable initially deferred for each row execute function public.check_admin_promotion_configuration();
create constraint trigger validate_promotion_targets after insert or update or delete on public.promotion_targets deferrable initially deferred for each row execute function public.check_admin_promotion_configuration();

create function public.save_admin_promotion(p_id uuid,p_payload jsonb,p_targets jsonb,p_expected_updated_at timestamptz default null)
returns public.promotions language plpgsql security definer set search_path=public as $$
declare previous public.promotions; result public.promotions; target jsonb; prior_targets jsonb; company uuid:=public.current_user_company_id();
begin
 if company is null or not public.has_pos_permission('promotion.manage') then raise exception 'INSUFFICIENT_PERMISSION'; end if;
 if coalesce(jsonb_typeof(p_targets),'')<>'array' or jsonb_array_length(p_targets)>100 then raise exception 'INVALID_PROMOTION_TARGETS'; end if;
 if p_id is null then
 insert into public.promotions(company_id,name,promotion_type,status) values(company,btrim(p_payload->>'name'),p_payload->>'promotion_type','DRAFT') returning * into previous;
 else
 select * into previous from public.promotions where id=p_id and company_id=company for update;
 if not found then raise exception 'PROMOTION_NOT_FOUND'; end if;
 if previous.branch_id is not null and not public.can_access_branch(previous.branch_id) then raise exception 'INSUFFICIENT_PERMISSION'; end if;
 if previous.updated_at is distinct from p_expected_updated_at then raise exception 'PROMOTION_CHANGED_REFRESH_REQUIRED'; end if;
 end if;
 if nullif(p_payload->>'branch_id','') is not null and not exists(select 1 from public.branches where id=(p_payload->>'branch_id')::uuid and company_id=company and public.can_access_branch(id)) then raise exception 'INSUFFICIENT_PERMISSION'; end if;
 select coalesce(jsonb_agg(to_jsonb(t)),'[]') into prior_targets from public.promotion_targets t where promotion_id=previous.id;
 update public.promotions set name=btrim(p_payload->>'name'),customer_description=p_payload->>'customer_description',promotion_type=p_payload->>'promotion_type',
 discount_value=coalesce((p_payload->>'discount_value')::numeric,0),minimum_spend=coalesce((p_payload->>'minimum_spend')::numeric,0),minimum_quantity=coalesce((p_payload->>'minimum_quantity')::int,0),
 max_discount=nullif(p_payload->>'max_discount','')::numeric,priority=coalesce((p_payload->>'priority')::int,0),
 starts_at=nullif(p_payload->>'starts_at','')::timestamptz,ends_at=nullif(p_payload->>'ends_at','')::timestamptz,
 start_time=nullif(p_payload->>'start_time','')::time,end_time=nullif(p_payload->>'end_time','')::time,
 days_of_week=array(select jsonb_array_elements_text(coalesce(p_payload->'days_of_week','[]'))::smallint),
 order_type=nullif(p_payload->>'order_type',''),branch_id=nullif(p_payload->>'branch_id','')::uuid,usage_limit=nullif(p_payload->>'usage_limit','')::int,
 stackable_with_promotions=coalesce((p_payload->>'stackable_with_promotions')::boolean,false),stackable_with_vouchers=coalesce((p_payload->>'stackable_with_vouchers')::boolean,false),stackable_with_manual_discount=coalesce((p_payload->>'stackable_with_manual_discount')::boolean,false),exclusive=coalesce((p_payload->>'exclusive')::boolean,false),
 status=coalesce(p_payload->>'status','DRAFT'),updated_at=clock_timestamp(),updated_by=auth.uid() where id=previous.id returning * into result;
 delete from public.promotion_targets where promotion_id=result.id;
 for target in select * from jsonb_array_elements(p_targets) loop
 insert into public.promotion_targets(promotion_id,target_type,product_id,category_id,required_quantity) values(result.id,target->>'target_type',nullif(target->>'product_id','')::uuid,nullif(target->>'category_id','')::uuid,coalesce((target->>'required_quantity')::int,1));
 end loop;
 perform public.validate_admin_promotion(result.id);
 perform public.write_pos_audit_diff('PROMOTION_CONFIGURED','PROMOTION',result.id,'Promotion configuration updated',to_jsonb(previous)||jsonb_build_object('targets',prior_targets),to_jsonb(result)||jsonb_build_object('targets',p_targets));
 return result;
end $$;
revoke all on function public.validate_admin_promotion(uuid),public.check_admin_promotion_configuration(),public.save_admin_promotion(uuid,jsonb,jsonb,timestamptz) from public,anon;
grant execute on function public.save_admin_promotion(uuid,jsonb,jsonb,timestamptz) to authenticated;
commit;
