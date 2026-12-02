begin;

-- Preserve the values involved in menu price/availability changes.  The
-- existing audit trigger supplies tenant, branch, actor, terminal and time.
do $patch$ declare definition text; begin
 select pg_get_functiondef('public.save_branch_product(uuid,uuid,jsonb)'::regprocedure) into definition;
 if position($needle$perform public.write_pos_audit('BRANCH_PRODUCT_UPDATED'$needle$ in definition)=0 then raise exception 'BRANCH_PRODUCT_AUDIT_PATCH_TARGET_NOT_FOUND'; end if;
 definition:=replace(definition,
  $old$perform public.write_pos_audit('BRANCH_PRODUCT_UPDATED','BRANCH_PRODUCT',result.id,null,$old$,
  $new$perform public.write_pos_audit_diff('BRANCH_PRODUCT_UPDATED','BRANCH_PRODUCT',result.id,nullif(btrim(p_patch->>'reason'),''),to_jsonb(old_row),to_jsonb(result),$new$);
 execute definition;

 select pg_get_functiondef('public.save_branch_product_option(uuid,uuid,jsonb)'::regprocedure) into definition;
 if position(' insert into public.branch_product_options(' in definition)=0 or position($needle$perform public.write_pos_audit('BRANCH_PRODUCT_OPTION_UPDATED'$needle$ in definition)=0 then raise exception 'BRANCH_OPTION_AUDIT_PATCH_TARGET_NOT_FOUND'; end if;
 definition:=replace(definition,
  ' insert into public.branch_product_options(',
  ' select * into old_row from public.branch_product_options where branch_id=p_branch_id and product_option_id=p_product_option_id for update; insert into public.branch_product_options(');
 definition:=replace(definition,
  $old$perform public.write_pos_audit('BRANCH_PRODUCT_OPTION_UPDATED','BRANCH_PRODUCT_OPTION',result.product_option_id,null,$old$,
  $new$perform public.write_pos_audit_diff('BRANCH_PRODUCT_OPTION_UPDATED','BRANCH_PRODUCT_OPTION',result.product_option_id,nullif(btrim(p_patch->>'reason'),''),to_jsonb(old_row),to_jsonb(result),$new$);
 execute definition;
end $patch$;

notify pgrst,'reload schema';
commit;
