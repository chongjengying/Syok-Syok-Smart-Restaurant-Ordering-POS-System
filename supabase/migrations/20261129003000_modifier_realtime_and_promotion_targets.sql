begin;
do $$
declare definition text; name text;
begin
 definition:=pg_get_functiondef('public.validate_admin_promotion(uuid)'::regprocedure);
 definition:=replace(definition,'if p.status<>''ACTIVE'' then return; end if;', $patch$
 if exists(select 1 from public.promotion_targets t where t.promotion_id=p.id and not (
   (p.promotion_type in ('ITEM_PERCENTAGE_DISCOUNT','ITEM_FIXED_DISCOUNT') and t.target_type='PRODUCT') or
   (p.promotion_type='CATEGORY_PERCENTAGE_DISCOUNT' and t.target_type='CATEGORY') or
   (p.promotion_type='BUY_X_GET_Y' and t.target_type in ('BUY_PRODUCT','GET_PRODUCT')) or
   (p.promotion_type in ('PERCENTAGE_DISCOUNT','FIXED_AMOUNT_DISCOUNT','MINIMUM_SPEND_DISCOUNT','HAPPY_HOUR') and t.target_type='ORDER')
 )) then raise exception 'PROMOTION_TARGET_TYPE_MISMATCH'; end if;
 if p.status<>'ACTIVE' then return; end if;
 $patch$);
 execute definition;
 if exists(select 1 from pg_publication where pubname='supabase_realtime') then
  foreach name in array array['product_option_groups','product_options'] loop
   if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=name) then execute format('alter publication supabase_realtime add table public.%I',name);end if;
  end loop;
 end if;
end $$;
notify pgrst,'reload schema';
commit;
