import assert from 'node:assert/strict';
import { createPosAuditFixture } from './pos-audit-fixture-local.mjs';

const fixture = await createPosAuditFixture();
let foreignFixture;
try {
  const auth = await fixture.request('/auth/v1/signup', { token: fixture.local.ANON_KEY, method: 'POST', body: {} });
  fixture.secrets.push(auth.access_token, auth.refresh_token);
  const device = crypto.randomUUID() + crypto.randomUUID();
  const activated = await fixture.request('/rest/v1/rpc/activate_terminal_with_code', {
    token: auth.access_token, method: 'POST', body: { p_code: fixture.activation.code, p_device_identifier: device, p_device_name: 'Menu QA register' },
  });
  fixture.secrets.push(activated.terminalCredential);
  const pos = (path, method = 'GET', body, expected) => fixture.request(path, { token: auth.access_token, proof: activated.terminalCredential, method, body, expected });
  const rpc = (name, body, expected) => pos(`/rest/v1/rpc/${name}`, 'POST', body, expected);
  await rpc('resolve_authenticated_terminal', { p_device_identifier: device });
  await pos('/functions/v1/staff-pin-session', 'POST', { staffId: fixture.staff.CASHIER.id, pin: fixture.staff.CASHIER.temporaryPin });
  await rpc('set_authenticated_terminal_staff_pin', { p_staff_id: fixture.staff.CASHIER.id, p_pin: fixture.staff.CASHIER.pin });
  await pos('/functions/v1/staff-pin-session', 'POST', { staffId: fixture.staff.CASHIER.id, pin: fixture.staff.CASHIER.pin });
  await rpc('open_cashier_shift', { p_opening_float: 0 });

  const order = (await pos('/functions/v1/orders', 'POST', { items: [{productId:fixture.product.id,quantity:1,optionIds:[],serviceMode:'TAKEAWAY'}],paymentMethod:'CASH',diningMode:'takeaway',idempotencyKey:crypto.randomUUID() })).data;
  await rpc('complete_pos_payment',{p_order_id:order.id,p_payment_method:'CASH',p_requested_amount:order.total,p_idempotency_key:crypto.randomUUID(),p_provider_id:null,p_payment_reference:null,p_received_amount:order.total});
  const today = new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kuala_Lumpur',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const args={p_date_from:today,p_date_to:today};
  const start=performance.now(); const own=await fixture.rpc('get_admin_dashboard',args); const elapsed=Math.round(performance.now()-start);
  assert.equal(own.sales.settledOrders,1); assert.equal(Number(own.sales.netSales),Number(order.total));
  assert.ok(elapsed<3000,`Dashboard RPC exceeded 3 seconds: ${elapsed}`);
  foreignFixture=await createPosAuditFixture();
  const other=await foreignFixture.rpc('get_admin_dashboard',args);
  assert.equal(other.sales.settledOrders,0); assert.equal(Number(other.sales.netSales),0);
  assert.ok(!JSON.stringify(other).includes(order.id));
  const forged=await foreignFixture.rpc('get_admin_dashboard',{...args,p_branch_id:fixture.branch.id});
  assert.equal(forged.sales.settledOrders,0); assert.ok(!JSON.stringify(forged).includes(order.id));
  const role=await fixture.rpc('create_admin_role',{p_name:'QA_READER',p_description:'Local denial regression'});
  await fixture.rpc('set_role_permissions',{p_role_id:role.id,p_permission_codes:['voucher.view']});
  const email=`denial-${fixture.suffix}@example.invalid`, password=crypto.randomUUID()+crypto.randomUUID();fixture.secrets.push(password);
  const user=await fixture.service('/auth/v1/admin/users','POST',{email,password,email_confirm:true});
  await fixture.service(`/rest/v1/profiles?id=eq.${user.id}`,'PATCH',{company_id:fixture.company.id,branch_id:fixture.branch.id,role_id:role.id,role_name:'CASHIER',status:'ACTIVE'});
  const login=await fixture.request('/auth/v1/token?grant_type=password',{token:fixture.local.ANON_KEY,method:'POST',body:{email,password}});fixture.secrets.push(login.access_token,login.refresh_token);
  await fixture.request('/rest/v1/rpc/get_admin_dashboard',{token:login.access_token,method:'POST',body:args,expected:[400,401,403]});
  const [voucher]=await fixture.admin('/rest/v1/vouchers','POST',{company_id:fixture.company.id,branch_id:fixture.branch.id,code:`DENY-${fixture.suffix}`,name:'Denial check',voucher_type:'FIXED',value:1,min_spend:0,status:'ACTIVE',starts_at:'2026-01-01',expires_at:'2027-12-31'});
  const response=await fetch(fixture.local.API_URL+`/rest/v1/vouchers?id=eq.${voucher.id}&select=id,status`,{method:'PATCH',headers:{apikey:fixture.local.ANON_KEY,Authorization:`Bearer ${login.access_token}`,'Content-Type':'application/json',Prefer:'return=representation',Accept:'application/vnd.pgrst.object+json'},body:JSON.stringify({status:'DISABLED'})});
  assert.ok([401,403,406].includes(response.status),`Unauthorized voucher update returned ${response.status}`);
  assert.equal((await fixture.service(`/rest/v1/vouchers?id=eq.${voucher.id}&select=status`))[0].status,'ACTIVE');
  console.log(`VERIFIED PASS: dashboard RPC ${elapsed}ms, real settled-sale total, foreign tenant/branch isolation, denied dashboard and voucher mutation`);
} catch(error){console.error('VERIFIED FAIL:',fixture.sanitize(error.message));process.exitCode=1;} finally {if(foreignFixture)await foreignFixture.cleanup();await fixture.cleanup();}
