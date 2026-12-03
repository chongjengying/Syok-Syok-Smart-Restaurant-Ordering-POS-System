import assert from 'node:assert/strict';
import { chromium, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createPosAuditFixture, getLocalPosAppOrigin } from './pos-audit-fixture-local.mjs';
const origin=await getLocalPosAppOrigin(),f=await createPosAuditFixture();
let browser,branchB,limitedId,terminalB,orderB;
const pass=message=>console.log('VERIFIED PASS: '+message);
// Execute only the proposed read-only body as an anonymous block. Never install it.
const migration=readFileSync(new URL('../supabase/migrations/20261203002000_scope_dashboard_branch_context.sql',import.meta.url),'utf8');
const functionBody=migration.split('AS $function$')[1]?.split('$function$')[0];
assert.ok(functionBody?.includes('return jsonb_build_object('));
function checkProposedDashboard(branchId,expectedTotal,expectedTables){
 assert.match(branchId,/^[a-f0-9-]{36}$/i);assert.match(f.adminAuthId,/^[a-f0-9-]{36}$/i);
 let body=functionBody.replace('declare',`declare p_date_from date := '${date}'; p_date_to date := '${date}'; p_dining_mode text; p_payment_method text; p_payment_provider_id text; p_staff_id uuid; p_branch_id uuid := '${branchId}'; p_granularity text := 'DAY'; tested_result jsonb;`);
 body=body.replace('return jsonb_build_object(','tested_result := jsonb_build_object(');
 const end=body.lastIndexOf('end;');assert.ok(end>0);
 body=body.slice(0,end)+`if (tested_result#>>'{sales,netSales}')::numeric <> ${Number(expectedTotal)} then raise exception 'PROPOSED_DASHBOARD_FINANCIAL_CONTEXT_FAILED'; end if; if (tested_result#>>'{live,tables,available}')::int <> ${Number(expectedTables)} then raise exception 'PROPOSED_DASHBOARD_TABLE_CONTEXT_FAILED'; end if; `+body.slice(end);
 const sql=`begin read only; select set_config('request.jwt.claims','{"sub":"${f.adminAuthId}","role":"authenticated"}',true); select set_config('request.jwt.claim.sub','${f.adminAuthId}',true); set local role authenticated; do $qa$ ${body} $qa$; rollback;`;
 const output=execFileSync('docker',['exec','-i','supabase_db_Pos_Order','psql','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'],{input:sql,encoding:'utf8'});assert.match(output,/ROLLBACK/);
}
const defects=[];
const defect=message=>{defects.push(message);console.error('VERIFIED FAIL: '+message);};
const date=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kuala_Lumpur'}).format(new Date());
const dashboardBody=branch=>({p_date_from:date,p_date_to:date,p_dining_mode:null,p_payment_method:null,p_payment_provider_id:null,p_staff_id:null,p_branch_id:branch,p_granularity:'DAY'});
try{
 browser=await chromium.launch();const page=await browser.newPage({viewport:{width:1280,height:900}});
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto(origin+'/admin');await page.locator('#current-email').fill(f.email);await page.locator('#current-password').fill(f.password);await page.getByRole('button',{name:/sign in/i}).last().click();await page.locator('.admin-shell').waitFor();
 await page.goto(origin+'/admin#admin/branches');
 const card=name=>page.locator('article').filter({has:page.getByRole('heading',{name,exact:true})});
 await expect(card(f.branch.name)).toContainText(f.branch.address);await expect(card(f.branch.name)).toContainText(f.branch.phone);
 await page.getByRole('button',{name:'Create branch',exact:true}).click();
 await page.getByLabel('Branch code / Outlet ID',{exact:true}).fill('BB'+f.suffix);
 await page.getByLabel('Branch name',{exact:true}).fill('Branch B '+f.suffix);
 await page.getByLabel('Phone number',{exact:true}).fill('+60123456789');
 await page.getByLabel('Street address line 1',{exact:true}).fill('Test address B');
 await page.getByRole('button',{name:'Save branch',exact:true}).click();
 await expect(page.getByRole('heading',{name:'New branch',exact:true})).toHaveCount(0);
 [branchB]=await f.admin('/rest/v1/branches?code=eq.BB'+f.suffix+'&select=*');assert.ok(branchB?.id);
 await page.reload();await expect(card(branchB.name)).toContainText('Test address B');
 await card(branchB.name).getByRole('button',{name:'Edit',exact:true}).click();
 await page.getByLabel('Branch name',{exact:true}).fill('Edited B '+f.suffix);
 await page.getByRole('button',{name:'Save branch',exact:true}).click();await expect(page.getByRole('heading',{name:'Edit branch',exact:true})).toHaveCount(0);
 await page.reload();await expect(card('Edited B '+f.suffix)).toBeVisible();await expect(card(f.branch.name)).toBeVisible();
 [branchB]=await f.admin('/rest/v1/branches?id=eq.'+branchB.id+'&select=*');
 await card(branchB.name).getByRole('button',{name:'Manage branch',exact:true}).click();
 await expect(page.getByRole('heading',{level:1})).toHaveText(branchB.code+' — '+branchB.name);
 await page.reload();await expect(page.getByRole('heading',{level:1})).toHaveText(branchB.code+' — '+branchB.name);
 await page.getByRole('button',{name:'← Branches',exact:true}).click();await expect(card(f.branch.name)).toBeVisible();
 pass('Real branch list/contact information, create/edit persistence, selected branch URL and refresh');
 for(const patch of [{name:'   '},{code:'!bad'},{phone:'   '},{address:'   '},{code:f.branch.code.toLowerCase()}]){
  await f.admin('/rest/v1/rpc/save_branch','POST',{p_id:null,p_payload:{...branchB,...patch},p_expected_revision:null},400);
 }
 const stale=await f.admin('/rest/v1/rpc/save_branch','POST',{p_id:branchB.id,p_payload:branchB,p_expected_revision:0},400);assert.match(stale.message,/CONFIGURATION_CHANGED/);
 pass('Backend required-field/code validation, case-insensitive duplicate code rejection and stale revision protection');

 // Real device context: even a forged branch in the payload must not move a sale.
 const auth=await f.request('/auth/v1/signup',{token:f.local.ANON_KEY,method:'POST',body:{}});f.secrets.push(auth.access_token,auth.refresh_token);
 const device=crypto.randomUUID()+crypto.randomUUID();const activated=await f.request('/rest/v1/rpc/activate_terminal_with_code',{token:auth.access_token,method:'POST',body:{p_code:f.activation.code,p_device_identifier:device,p_device_name:'Branch isolation regression'}});f.secrets.push(activated.terminalCredential);
 const pos=(path,body,expected)=>f.request(path,{token:auth.access_token,proof:activated.terminalCredential,method:'POST',body,expected});
 const rpc=(name,body,expected)=>pos('/rest/v1/rpc/'+name,body,expected);
 await rpc('resolve_authenticated_terminal',{p_device_identifier:device});
 await pos('/functions/v1/staff-pin-session',{staffId:f.staff.CASHIER.id,pin:f.staff.CASHIER.temporaryPin});await rpc('set_authenticated_terminal_staff_pin',{p_staff_id:f.staff.CASHIER.id,p_pin:f.staff.CASHIER.pin});await pos('/functions/v1/staff-pin-session',{staffId:f.staff.CASHIER.id,pin:f.staff.CASHIER.pin});
 await rpc('open_cashier_shift',{p_opening_float:0});
 const orderBody={items:[{productId:f.product.id,quantity:1,optionIds:[],serviceMode:'TAKEAWAY'}],paymentMethod:'CASH',diningMode:'takeaway',branchId:branchB.id,idempotencyKey:crypto.randomUUID()};
 const order=(await pos('/functions/v1/orders',orderBody)).data;assert.equal(order.branch_id,f.branch.id);
 await rpc('complete_pos_payment',{p_order_id:order.id,p_payment_method:'CASH',p_requested_amount:order.total,p_idempotency_key:crypto.randomUUID(),p_provider_id:null,p_payment_reference:null,p_received_amount:order.total});
 const receipt=await f.rpc('get_pos_receipt',{p_order_id:order.id});
 const first=await f.rpc('get_admin_dashboard',dashboardBody(f.branch.id)),second=await f.rpc('get_admin_dashboard',dashboardBody(branchB.id));
 assert.equal(first.branchName,f.branch.name);assert.equal(second.branchName,branchB.name);assert.equal(Number(first.sales.netSales),Number(order.total));assert.equal(Number(second.sales.netSales),0);assert.equal(Number(second.orders.total),0);
 assert.ok(first.recentOrders.some(row=>row.id===order.id||row.order_id===order.id));assert.equal(second.recentOrders.length,0);
 pass('Authenticated terminal branch overrides forged payload context; real dashboard A/B totals and records isolate correctly');
 const branchBTables=await f.admin('/rest/v1/restaurant_tables?branch_id=eq.'+branchB.id+'&status=eq.AVAILABLE&is_active=eq.true&select=id');
 if(Number(second.live.tables.available)!==branchBTables.length)defect('Branch B dashboard shows '+second.live.tables.available+' available tables; actual Branch B tables: '+branchBTables.length);
 await f.rpc('assign_user_branch',{p_user_id:order.user_id,p_branch_id:branchB.id,p_is_primary:true});
 try{
  const movedA=await f.rpc('get_admin_dashboard',dashboardBody(f.branch.id)),movedB=await f.rpc('get_admin_dashboard',dashboardBody(branchB.id));
  if(Number(movedA.sales.netSales)!==Number(order.total)||Number(movedB.sales.netSales)!==0)defect('Moving cashier primary branch reattributes historical receipts: A '+movedA.sales.netSales+', B '+movedB.sales.netSales+'; stored order remains in A');
  const branchATables=await f.admin('/rest/v1/restaurant_tables?branch_id=eq.'+f.branch.id+'&status=eq.AVAILABLE&is_active=eq.true&select=id');
  checkProposedDashboard(f.branch.id,order.total,branchATables.length);
  checkProposedDashboard(branchB.id,0,branchBTables.length);
  pass('Prepared migration body compiles and reconciles A/B sales and tables after cashier move under authenticated RLS in READ ONLY transactions; function not installed');
 }finally{await f.rpc('assign_user_branch',{p_user_id:order.user_id,p_branch_id:f.branch.id,p_is_primary:true});}


 await page.goto(origin+'/admin#admin/dashboard');
 const select=page.getByRole('combobox',{name:'Dashboard branch',exact:true});await expect(select).toBeVisible();
 const requests=[];page.on('request',request=>{if(request.url().includes('/rpc/get_admin_dashboard'))requests.push(request.postDataJSON());});
 await select.selectOption(f.branch.id);await expect(page.locator('.admin-summary-card').first()).toContainText(Number(order.total).toFixed(2));
 await select.selectOption(branchB.id);await expect(page.locator('.admin-summary-card').first()).toContainText('0.00');
 assert.ok(requests.some(body=>body.p_branch_id===f.branch.id));assert.ok(requests.some(body=>body.p_branch_id===branchB.id));
 // Delay an actual backend response to reproduce rapid branch switching without mock success data.
 let release,arrived;const held=new Promise(resolve=>release=resolve),seen=new Promise(resolve=>arrived=resolve);
 await page.route('**/rest/v1/rpc/get_admin_dashboard',async route=>{const body=route.request().postDataJSON();if(body.p_branch_id===f.branch.id){const response=await route.fetch();arrived();await held;await route.fulfill({response});}else await route.continue();});
 await select.selectOption(f.branch.id);await seen;await expect(page.locator('.admin-summary-card')).toHaveCount(0);
 await select.selectOption(branchB.id);await expect(page.locator('.admin-summary-card').first()).toContainText('0.00');release();await page.unrouteAll({behavior:'wait'});
 await expect(page.locator('.admin-summary-card').first()).toContainText('0.00');
 await page.reload();await expect(select).toHaveValue(''); // Existing documented UI default is the explicit All branches option.
 pass('Browser selection changes API branch IDs, hides previous totals while loading, ignores delayed old responses, refresh defaults explicitly to All branches');

 // Seed a real unpaid Branch B sale through its own authenticated device.
 terminalB=await f.rpc('save_pos_terminal',{p_id:null,p_branch_id:branchB.id,p_code:'BBT'+f.suffix,p_name:'Branch B regression terminal',p_type:'CASHIER'});
 await f.rpc('save_terminal_access',{p_terminal_id:terminalB.id,p_access_mode:'ALL_BRANCH_STAFF',p_allowed_roles:['CASHIER','MANAGER','WAITER'],p_staff_ids:[]});
 const staffB=(await f.admin('/functions/v1/admin-users','POST',{name:'Branch B cashier',staffCode:'CB'+f.suffix,role:'CASHIER',branchId:branchB.id,pinMode:'ADMIN_TEMPORARY'},201)).data;
 let pinB;do{pinB=String(crypto.getRandomValues(new Uint32Array(1))[0]%1000000).padStart(6,'0');}while(/^(\d)\1{5}$/.test(pinB)||['012345','123456','234567','345678','456789','567890','987654','876543','765432','654321','543210'].includes(pinB));
 f.secrets.push(staffB.temporaryPin,pinB);
 const [categoryB]=await f.service('/rest/v1/categories','POST',{name:'Branch B fixture category',company_id:f.company.id,branch_id:branchB.id,status:true});
 const [productB]=await f.service('/rest/v1/products','POST',{category_id:categoryB.id,company_id:f.company.id,branch_id:branchB.id,product_name:'Branch B fixture product',sell_price:7,cost_price:3,status:true,is_available:true});
 const codeB=await f.rpc('create_terminal_activation_code',{p_terminal_id:terminalB.id,p_force_new:true});f.secrets.push(codeB.code);
 const authB=await f.request('/auth/v1/signup',{token:f.local.ANON_KEY,method:'POST',body:{}});f.secrets.push(authB.access_token,authB.refresh_token);
 const deviceB=crypto.randomUUID()+crypto.randomUUID();const activatedB=await f.request('/rest/v1/rpc/activate_terminal_with_code',{token:authB.access_token,method:'POST',body:{p_code:codeB.code,p_device_identifier:deviceB,p_device_name:'Branch B regression'}});f.secrets.push(activatedB.terminalCredential);
 const posB=(path,body)=>f.request(path,{token:authB.access_token,proof:activatedB.terminalCredential,method:'POST',body});
 await posB('/rest/v1/rpc/resolve_authenticated_terminal',{p_device_identifier:deviceB});
 await posB('/functions/v1/staff-pin-session',{staffId:staffB.id,pin:staffB.temporaryPin});await posB('/rest/v1/rpc/set_authenticated_terminal_staff_pin',{p_staff_id:staffB.id,p_pin:pinB});await posB('/functions/v1/staff-pin-session',{staffId:staffB.id,pin:pinB});
 await posB('/rest/v1/rpc/open_cashier_shift',{p_opening_float:0});
 orderB=(await posB('/functions/v1/orders',{...orderBody,items:[{productId:productB.id,quantity:2,optionIds:[],serviceMode:'TAKEAWAY'}],branchId:f.branch.id,idempotencyKey:crypto.randomUUID()})).data;assert.equal(orderB.branch_id,branchB.id);
 // Account branch scope is enforced independently from the dashboard filter.
 const password=crypto.randomUUID()+crypto.randomUUID();f.secrets.push(password);
 const account=await f.service('/auth/v1/admin/users','POST',{email:'branch-scope-'+f.suffix.toLowerCase()+'@example.invalid',password,email_confirm:true});limitedId=account.id;
 const [role]=await f.service('/rest/v1/roles?company_id=eq.'+f.company.id+'&name=eq.MANAGER&select=id');
 await f.service('/rest/v1/profiles?id=eq.'+limitedId,'PATCH',{name:'Branch A scoped manager',company_id:f.company.id,branch_id:f.branch.id,default_branch_id:f.branch.id,role_id:role.id,role_name:'MANAGER',status:'ACTIVE'});
 await f.rpc('assign_user_branch',{p_user_id:limitedId,p_branch_id:f.branch.id,p_is_primary:true});
 const grants=await f.service('/rest/v1/role_permissions?role_id=eq.'+role.id+'&select=permissions(code)');
 await f.rpc('set_role_permissions',{p_role_id:role.id,p_permission_codes:[...new Set([...grants.map(row=>row.permissions.code),'branch.view','branch.update','settings.manage'])]});
 const limitedAuth=await f.request('/auth/v1/token?grant_type=password',{token:f.local.ANON_KEY,method:'POST',body:{email:account.email,password}});f.secrets.push(limitedAuth.access_token,limitedAuth.refresh_token);
 const limited=(path,method='GET',body,expected)=>f.request(path,{token:limitedAuth.access_token,method,body,expected});
 const hiddenOrders=await limited('/rest/v1/orders?id=eq.'+orderB.id+'&select=id');assert.deepEqual(hiddenOrders,[]);
 const visible=await limited('/rest/v1/branches?select=id');assert.deepEqual(visible.map(row=>row.id),[f.branch.id]);
 await limited('/rest/v1/rpc/get_branch_management','POST',{p_branch_id:branchB.id},[400,403]);
 await limited('/rest/v1/rpc/save_branch','POST',{p_id:branchB.id,p_payload:branchB,p_expected_revision:branchB.revision},[400,403]);
 const inaccessibleDashboard=await limited('/rest/v1/rpc/get_admin_dashboard','POST',dashboardBody(branchB.id),[200,400,403]);
 if(inaccessibleDashboard.sales){assert.equal(Number(inaccessibleDashboard.sales.netSales),0);assert.equal(Number(inaccessibleDashboard.orders.total),0);assert.notEqual(inaccessibleDashboard.branchName,branchB.name);}
 const own=await limited('/rest/v1/rpc/get_branch_management','POST',{p_branch_id:f.branch.id});assert.equal(own.branch.id,f.branch.id);
 const [defaultProfile]=await limited('/rest/v1/profiles?id=eq.'+limitedId+'&select=branch_id,default_branch_id');assert.equal(defaultProfile.branch_id,f.branch.id);assert.equal(defaultProfile.default_branch_id,f.branch.id);
 await rpc('save_branch',{p_id:null,p_payload:{code:'DENIED',name:'Denied',address:'Denied',phone:'123'},p_expected_revision:null},[400,403]);
 pass('Same-company branch-scoped manager cannot read/change branch B or request its dashboard; cashier cannot create branches');

 // Supported lifecycle is deactivation, preserving all financial references.
 await page.goto(origin+'/admin#admin/branches');await card(f.branch.name).getByRole('button',{name:'Edit',exact:true}).click();await page.getByRole('combobox',{name:'Status',exact:true}).selectOption('INACTIVE');
 page.once('dialog',dialog=>dialog.dismiss());await page.getByRole('button',{name:'Save branch',exact:true}).click();
 assert.equal((await f.admin('/rest/v1/branches?id=eq.'+f.branch.id+'&select=status'))[0].status,'ACTIVE');
 page.once('dialog',dialog=>dialog.accept());await page.getByRole('button',{name:'Save branch',exact:true}).click();await expect(page.getByRole('heading',{name:'Edit branch',exact:true})).toHaveCount(0);await page.reload();await expect(card(f.branch.name)).toContainText('INACTIVE');
 assert.deepEqual(await f.rpc('get_pos_receipt',{p_order_id:order.id}),receipt);
 const history=await f.rpc('list_admin_orders',{p_search:order.order_number,p_status:null,p_payment_status:null,p_dining_mode:null,p_date_from:null,p_date_to:null,p_limit:25,p_offset:0});assert.ok(history.rows.some(row=>row.id===order.id));
 const paymentHistory=await f.rpc('list_admin_payments',{p_search:order.order_number,p_method:null,p_status:null,p_provider_id:null,p_date_from:null,p_date_to:null,p_limit:25,p_offset:0});assert.ok(paymentHistory.rows.length>0);
 const report=await f.rpc('get_pos_report_page_v1',{p_report_id:'daily-sales',p_date_from:date,p_date_to:date,p_search:order.order_number,p_sort_key:null,p_sort_direction:'asc',p_limit:100,p_offset:0});assert.ok(report.rows.length>0);
 await pos('/functions/v1/orders',{...orderBody,idempotencyKey:crypto.randomUUID()},[400,401,403]);
 await f.admin('/rest/v1/rpc/save_pos_terminal','POST',{p_id:null,p_branch_id:f.branch.id,p_code:'INACTIVE',p_name:'Blocked',p_type:'CASHIER'},400);
 // A rollback-only delete attempt tests FK protection without changing retained records.
 const constraintCheck=execFileSync('docker',['exec','-i','supabase_db_Pos_Order','psql','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'],{input:`begin; do $$ begin begin delete from public.branches where id='${f.branch.id}'::uuid; raise exception 'BRANCH_DELETE_WAS_NOT_RESTRICTED'; exception when foreign_key_violation then null; end; end $$; rollback;`,encoding:'utf8'});assert.match(constraintCheck,/ROLLBACK/);
 assert.equal((await f.admin('/rest/v1/branches?id=eq.'+f.branch.id+'&select=id')).length,1);
 assert.deepEqual(errors,[]);
 if(defects.length)process.exitCode=1;
 pass('Confirmed deactivation blocks new operational activity and terminal creation, retains orders/payments/receipt/reports; FK restriction prevents historical branch deletion');
}catch(error){console.error('VERIFIED FAIL: '+f.sanitize(error.message));process.exitCode=1;}
finally{
 await browser?.close();
 if(limitedId)await f.service('/rest/v1/profiles?id=eq.'+limitedId,'PATCH',{status:'INACTIVE'});
 if(orderB)await f.admin('/functions/v1/orders/'+orderB.id+'/cancel','POST',{reason:'Local branch B fixture retired'},[200,409]);
 if(branchB){const shifts=await f.service('/rest/v1/cashier_shifts?branch_id=eq.'+branchB.id+'&status=eq.OPEN&select=id,opening_float');for(const shift of shifts)await f.rpc('force_close_cashier_shift',{p_shift_id:shift.id,p_actual_cash:shift.opening_float,p_reason:'Local branch B fixture retired'});}
 if(terminalB)await f.rpc('manage_terminal_device',{p_terminal_id:terminalB.id,p_action:'REVOKE',p_reason:'Local branch B fixture retired'});
 if(branchB){const [current]=await f.service('/rest/v1/branches?id=eq.'+branchB.id+'&select=*');if(current.status==='ACTIVE')await f.rpc('save_branch',{p_id:current.id,p_payload:{...current,status:'INACTIVE'},p_expected_revision:current.revision});}
 await f.cleanup();
}
