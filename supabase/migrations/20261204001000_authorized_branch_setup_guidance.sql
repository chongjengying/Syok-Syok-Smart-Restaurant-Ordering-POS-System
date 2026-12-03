begin;
-- Extend setup guidance to accounts with both settings and branch visibility.
-- The requested branch remains tenant- and branch-scoped. Optional progress
-- details remain hidden when the caller cannot view the corresponding module.
do $migration$
declare
  definition text;
  old_guard constant text := 'if company_key is null or not public.is_company_owner() then';
  old_return constant text := '''menu'',coalesce(menu_ready,false),''checkout'',coalesce(checkout_ready,false),
    ''staff'',coalesce(staff_ready,false),';
  new_return constant text := $replacement$
    'menu',case when public.is_company_owner() or public.has_pos_permission('product.view') then coalesce(menu_ready,false) else null end,
    'checkout',coalesce(checkout_ready,false),
    'staff',case when public.is_company_owner() or public.has_pos_permission('user.view') then coalesce(staff_ready,false) else null end,
$replacement$;
begin
  select pg_get_functiondef('public.get_branch_setup_progress(uuid)'::regprocedure) into definition;
  if position(old_guard in definition)=0 or position(old_return in definition)=0 then
    raise exception 'Unexpected branch setup progress authorization; review required';
  end if;
  definition:=replace(definition,old_guard,
    'if company_key is null or not (public.is_company_owner() or (public.has_pos_permission(''settings.view'') and public.has_pos_permission(''branch.view''))) then');
  definition:=replace(definition,old_return,new_return);
  execute definition;
end $migration$;
notify pgrst,'reload schema';
commit;
