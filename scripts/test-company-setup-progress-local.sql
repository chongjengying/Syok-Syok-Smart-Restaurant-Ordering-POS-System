\set ON_ERROR_STOP on
begin;
do $$
declare owner_id uuid:=gen_random_uuid(); other_id uuid:=gen_random_uuid(); staff_user uuid:=gen_random_uuid(); staff_key uuid:=gen_random_uuid(); delegated_user uuid:=gen_random_uuid();
 company_key uuid; branch_key uuid; second_branch uuid; foreign_branch uuid; category_key uuid; product_key uuid; role_key uuid; result jsonb;
begin
 insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data,is_anonymous)
 values(owner_id,owner_id||'@example.invalid',now(),'{"full_name":"Setup owner","company_onboarding":true}',false),
       (other_id,other_id||'@example.invalid',now(),'{"full_name":"Other user","company_onboarding":true}',false);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'role','authenticated')::text,true);
 result:=public.create_onboarding_company('Progress company','QAP_'||upper(left(replace(owner_id::text,'-',''),12)),'FOOD_BEVERAGE','Malaysia','');
 company_key:=(result->>'company_id')::uuid;
 result:=public.complete_onboarding_branch_details('{"branchName":"First branch","branchCode":"MAIN","branchAddress":"Test street","branchTimezone":"Asia/Kuala_Lumpur","branchCurrency":"MYR","operatingHours":"Daily 09:00-18:00","taxEnabled":"false","taxName":"Tax","taxRate":"0","taxMode":"EXCLUSIVE"}');
 branch_key:=(result->>'branch_id')::uuid;
 result:=public.get_company_setup_progress();
 if result->>'menu'<>'false' or result->>'checkout'<>'false' or result->>'staff'<>'false' then raise exception 'Empty setup reported complete'; end if;
 insert into public.categories(name,category_code,company_id,branch_id,status) values('Test category','QA_SETUP_CAT',company_key,branch_key,true) returning id into category_key;
 insert into public.products(category_id,company_id,branch_id,product_name,product_code,cost_price,sell_price,status,is_available)
 values(category_key,company_key,branch_key,'Test item','QA_SETUP_ITEM',1,10,true,true) returning id into product_key;
 result:=public.get_company_setup_progress();
 if result->>'menu'<>'true' or result->>'checkout'<>'false' then raise exception 'Saved menu not reflected'; end if;
 update public.branch_products set sold_out=true where branch_id=branch_key and product_id=product_key;
 if public.get_company_setup_progress()->>'menu'<>'false' then raise exception 'Unavailable menu still complete'; end if;
 update public.branch_products set sold_out=false where branch_id=branch_key and product_id=product_key;
 perform public.save_branch_configuration(branch_key,'{"payment":{"cashEnabled":true},"receipt_config":{"showOrderNumber":true}}', (select revision from public.branches where id=branch_key));
 if public.get_company_setup_progress()->>'checkout'<>'true' then raise exception 'Saved checkout not reflected'; end if;
 perform public.save_branch_configuration(branch_key,'{"payment":{"cashEnabled":false}}', (select revision from public.branches where id=branch_key));
 if public.get_company_setup_progress()->>'checkout'<>'false' then raise exception 'Disabled payment still complete'; end if;
 insert into auth.users(id,email,email_confirmed_at,is_anonymous) values(staff_user,staff_user||'@example.invalid',now(),false);
 select id into role_key from public.roles where company_id=company_key and name='CASHIER';
 update public.profiles set company_id=company_key,branch_id=branch_key,role_id=role_key,role_name='CASHIER',status='ACTIVE' where id=staff_user;
 insert into public.staff(id,staff_code,name,company_id,branch_id,role_id,legacy_profile_id) values(staff_key,'QA_STAFF','Test staff',company_key,branch_key,role_key,staff_user);
 insert into public.staff_branch_assignments(staff_id,branch_id,status) values(staff_user,branch_key,'ACTIVE') on conflict(staff_id,branch_id) do update set status='ACTIVE',removed_at=null;
 if public.get_company_setup_progress()->>'staff'<>'false' then raise exception 'Missing PIN reported complete'; end if;
 insert into public.staff_pin_credentials_v2(staff_id,status,pin_hash) values(staff_key,'ACTIVE',extensions.crypt(gen_random_uuid()::text,extensions.gen_salt('bf')));
 if public.get_company_setup_progress()->>'staff'<>'true' then raise exception 'Configured staff not reflected'; end if;
 update public.staff set active=false where id=staff_key;
 if public.get_company_setup_progress()->>'staff'<>'false' then raise exception 'Inactive staff still complete'; end if;
 insert into public.branches(company_id,code,name,status) values(company_key,'SECOND','Second branch','ACTIVE') returning id into second_branch;
 insert into public.pos_terminals(company_id,branch_id,terminal_code,name,terminal_type,status,registration_status) values
   (company_key,branch_key,'QA_FIRST','First terminal','CASHIER','ACTIVE','UNREGISTERED'),
   (company_key,second_branch,'QA_SECOND','Second terminal','CASHIER','ACTIVE','UNREGISTERED');
 if has_function_privilege('anon','public.get_branch_setup_progress(uuid)','EXECUTE') then raise exception 'Anonymous branch progress exposed'; end if;
 result:=public.get_branch_setup_progress(branch_key);
 if jsonb_array_length(result->'terminals')<>1 or result->'terminals'->0->>'code'<>'QA_FIRST' or result->>'menu'<>'true' then raise exception 'First branch setup scope wrong'; end if;
 result:=public.get_branch_setup_progress(second_branch);
 if jsonb_array_length(result->'terminals')<>1 or result->'terminals'->0->>'code'<>'QA_SECOND' or result->>'staff'<>'false' then raise exception 'Second branch setup scope wrong'; end if;
 if result::text like '%device_identifier%' or result::text like '%auth_user_id%' then raise exception 'Terminal credential metadata exposed'; end if;
 delete from public.role_permissions where role_id=(select id from public.roles where company_id=company_key and name='ADMIN') and permission_id=(select id from public.permissions where code='terminal.view');
 result:=public.get_branch_setup_progress(second_branch);
 if result->>'terminal_access'<>'false' or jsonb_array_length(result->'terminals')<>0 then raise exception 'Terminal data exposed without permission'; end if;
 insert into public.role_permissions(role_id,permission_id) select r.id,p.id from public.roles r cross join public.permissions p where r.company_id=company_key and r.name='ADMIN' and p.code='terminal.view' on conflict do nothing;

 insert into public.companies(code,name,tax_type) values('FOREIGN_SETUP','Foreign setup','TAX_EXEMPT') returning id into foreign_branch;
 insert into public.branches(company_id,code,name,status) values(foreign_branch,'FOREIGN','Foreign branch','ACTIVE') returning id into foreign_branch;
 begin perform public.get_branch_setup_progress(foreign_branch); raise exception 'Foreign branch progress exposed';
 exception when insufficient_privilege then null; end;
 raise notice 'VERIFIED PASS: per-branch setup and terminal scope; foreign company denied';
 insert into auth.users(id,email,email_confirmed_at,is_anonymous) values(delegated_user,delegated_user||'@example.invalid',now(),false);
 perform set_config('app.admin_profile_write','allowed',true);
 update public.profiles set company_id=company_key,branch_id=branch_key,role_id=role_key,role_name='CASHIER',status='ACTIVE' where id=delegated_user;
 insert into public.staff_branch_assignments(staff_id,branch_id,status) values(delegated_user,branch_key,'ACTIVE') on conflict(staff_id,branch_id) do update set status='ACTIVE',removed_at=null;
 delete from public.role_permissions where role_id=role_key and permission_id in (select id from public.permissions where code in ('product.view','user.view','terminal.view'));
 insert into public.role_permissions(role_id,permission_id) select role_key,id from public.permissions where code in ('settings.view','branch.view') on conflict do nothing;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',delegated_user,'role','authenticated')::text,true);
 result:=public.get_branch_setup_progress(branch_key);
 if result->'menu'<>'null'::jsonb or result->'staff'<>'null'::jsonb or result->>'terminal_access'<>'false' or jsonb_array_length(result->'terminals')<>0 then raise exception 'Delegated guidance disclosed restricted module details'; end if;
 begin perform public.get_branch_setup_progress(second_branch); raise exception 'Unauthorized branch progress exposed';
 exception when insufficient_privilege then null; end;
 raise notice 'VERIFIED PASS: delegated settings guidance respects module and branch permissions';
 perform set_config('request.jwt.claims',jsonb_build_object('sub',other_id,'role','authenticated')::text,true);
 begin perform public.get_branch_setup_progress(branch_key); raise exception 'Other account accessed branch progress';
 exception when insufficient_privilege then null; end;
 begin perform public.get_company_setup_progress(); raise exception 'Other account accessed setup progress';
 exception when insufficient_privilege then null; end;
 raise notice 'VERIFIED PASS: setup progress follows saved first-branch data and denies other users';
end $$;
rollback;
