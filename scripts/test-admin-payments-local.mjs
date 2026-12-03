import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chromium, expect } from '@playwright/test';
import { createPosAuditFixture, getLocalPosAppOrigin } from './pos-audit-fixture-local.mjs';
const origin = await getLocalPosAppOrigin();
const f = await createPosAuditFixture();
let browser;
let standaloneRefundBlocked = false;
try {
  // These are isolated local ledger fixtures, never gateway requests or real money.
  const auth = await f.request('/auth/v1/signup', { token: f.local.ANON_KEY, method: 'POST', body: {} });
  f.secrets.push(auth.access_token, auth.refresh_token);
  const device = crypto.randomUUID() + crypto.randomUUID();
  const activated = await f.request('/rest/v1/rpc/activate_terminal_with_code', { token: auth.access_token, method: 'POST', body: { p_code: f.activation.code, p_device_identifier: device, p_device_name: 'Sandbox payments QA' } });
  f.secrets.push(activated.terminalCredential);
  const pos = (path, method = 'GET', body) => f.request(path, { token: auth.access_token, proof: activated.terminalCredential, method, body });
  const rpc = (name, body) => pos('/rest/v1/rpc/' + name, 'POST', body);
  await rpc('resolve_authenticated_terminal', { p_device_identifier: device });
  await pos('/functions/v1/staff-pin-session', 'POST', { staffId: f.staff.CASHIER.id, pin: f.staff.CASHIER.temporaryPin });
  await rpc('set_authenticated_terminal_staff_pin', { p_staff_id: f.staff.CASHIER.id, p_pin: f.staff.CASHIER.pin });
  await pos('/functions/v1/staff-pin-session', 'POST', { staffId: f.staff.CASHIER.id, pin: f.staff.CASHIER.pin });
  await rpc('open_cashier_shift', { p_opening_float: 0 });
  await f.service('/rest/v1/products?id=eq.'+f.product.id, 'PATCH', { sell_price: 11.48 });
  await f.service('/rest/v1/branches?id=eq.'+f.branch.id, 'PATCH', { configuration: { tax_enabled: false, service_charge_enabled: false } });
  const order = (await pos('/functions/v1/orders', 'POST', { items: [{ productId: f.product.id, quantity: 2, optionIds: [], specialRequest: '', serviceMode: 'TAKEAWAY' }], paymentMethod: 'CASH', diningMode: 'takeaway', idempotencyKey: crypto.randomUUID() })).data;
  assert.equal(Number(order.total),22.96);
  // Settle only local cash sandbox payments; no provider or bank is contacted.
  for (const amount of ['9.90','0.59','0.99','11.48']) await pos('/functions/v1/payments', 'POST', { orderId: order.id, splitType: 'AMOUNT', paymentMethod: 'CASH', amount, receivedAmount: '20.00', idempotencyKey: crypto.randomUUID() });
  const paid = await f.service('/rest/v1/payments?order_id=eq.'+order.id+'&status=eq.PAID&select=*');
  assert.equal(paid.length,4);
  const baseTime = Date.now();
  const seeds = Array.from({ length: 27 }, (_, index) => ({
    order_id: order.id, user_id: f.adminAuthId, branch_id: f.branch.id,
    payment_number: `QA-PAY-${f.suffix}-${String(index).padStart(2,'0')}`,
    optional_reference_no: `QA-REF-${f.suffix}-${index}`,
    payment_method: index === 6 ? 'CARD' : 'CASH',
    status: index < 4 ? 'PAID' : ['PENDING','FAILED','VOIDED','CANCELLED','PROCESSING'][(index-4)%5],
    amount: index < 4 ? [9.90,0.59,0.99,11.48][index] : 11.48,
    received_amount: index < 4 ? 20 : null, change_amount: index < 4 ? 20-[9.90,0.59,0.99,11.48][index] : null,
    split_type: 'AMOUNT', created_at: new Date(baseTime-index*1000).toISOString(), paid_at: index < 4 ? new Date(baseTime-index*1000).toISOString() : null,
  }));
  for (let index = 0; index < 4; index++) {
    const payment = paid.find(row => Number(row.amount) === seeds[index].amount);
    await f.service('/rest/v1/payments?id=eq.'+payment.id, 'PATCH', { payment_number: seeds[index].payment_number, optional_reference_no: seeds[index].optional_reference_no, created_at: seeds[index].created_at, paid_at: seeds[index].paid_at });
  }
  await f.service('/rest/v1/payments?order_id=eq.'+order.id+'&status=eq.PENDING', 'PATCH', { status: 'CANCELLED' });
  const existing = await f.service('/rest/v1/payments?order_id=eq.'+order.id+'&select=id');
  // An initial pending ledger row may be reused by the first payment.
  const extra = existing.length - 4;
  assert.ok(extra <= 1);
  const sqlLiteral = value => "'" + String(value).replaceAll("'", "''") + "'";
  const claims = JSON.parse(Buffer.from(auth.access_token.split('.')[1], 'base64url').toString());
  const seedSql = `begin;
    do $$ begin
      perform set_config('request.jwt.claims',${sqlLiteral(JSON.stringify(claims))},true);
      perform set_config('request.headers',${sqlLiteral(JSON.stringify({ 'x-pos-device-credential': activated.terminalCredential }))},true);
    end $$;
    insert into public.payments(order_id,user_id,branch_id,payment_number,optional_reference_no,payment_method,status,amount,received_amount,change_amount,split_type,created_at,paid_at)
    select order_id,user_id,branch_id,payment_number,optional_reference_no,payment_method,status,amount,received_amount,change_amount,split_type,created_at,paid_at
    from jsonb_to_recordset(${sqlLiteral(JSON.stringify(seeds.slice(4,27-extra)))}::jsonb)
    as x(order_id uuid,user_id uuid,branch_id uuid,payment_number varchar,optional_reference_no text,payment_method varchar,status varchar,amount numeric,received_amount numeric,change_amount numeric,split_type varchar,created_at timestamptz,paid_at timestamptz);
    commit;`;
  execFileSync('docker',['exec','-i','supabase_db_Pos_Order','psql','-X','-q','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'],{ input: seedSql, stdio: ['pipe','pipe','pipe'] });
  const source = await f.service('/rest/v1/payments?order_id=eq.'+order.id+'&select=*&order=created_at.desc,id.desc');
  const api = await f.rpc('list_admin_payments', { p_provider_id: null, p_limit: 25 });
  assert.equal(api.total,27); assert.equal(new Set(api.rows.map(row => row.id)).size,25);
  assert.deepEqual(api.rows.map(row => row.payment_number),source.slice(0,25).map(row=>row.payment_number));
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors=[]; page.on('pageerror', error=>errors.push(error.message));
  await page.goto(origin+'/admin'); await page.locator('#current-email').fill(f.email); await page.locator('#current-password').fill(f.password);
  await page.getByRole('button',{name:/sign in/i}).last().click(); await page.locator('.admin-shell').waitFor();
  await page.goto(origin+'/admin#admin/payments'); await expect(page.locator('tbody tr')).toHaveCount(25);
  for (const [index,amount] of ['9.90','0.59','0.99','11.48'].entries()) await expect(page.locator('tbody tr').filter({has:page.getByRole('button',{name:seeds[index].payment_number,exact:true})})).toContainText('RM '+amount);
  await page.getByRole('button',{name:'Next',exact:true}).click(); await expect(page.locator('tbody tr')).toHaveCount(2);
  await page.getByRole('textbox',{name:'Search payments'}).fill(seeds[3].optional_reference_no);
  await expect(page.locator('tbody tr')).toHaveCount(1); await expect(page.locator('tbody')).toContainText(seeds[3].payment_number);
  await page.getByRole('button',{name:seeds[3].payment_number,exact:true}).click();
  let dialog=page.getByRole('dialog'); await expect(dialog).toContainText('RM 11.48'); await expect(dialog).toContainText('RM 20.00'); await expect(dialog).toContainText('RM 8.52'); await expect(dialog).toContainText(seeds[3].optional_reference_no);
  await page.keyboard.press('Escape');
  await page.getByRole('textbox',{name:'Search payments'}).fill('');
  await page.getByRole('combobox',{name:'Status',exact:true}).selectOption('VOIDED');
  await expect(page.locator('tbody tr')).toHaveCount(source.filter(row=>row.status==='VOIDED').length);
  await page.getByRole('combobox',{name:'Payment method',exact:true}).selectOption('CARD'); await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(page.locator('tbody')).toContainText(source.find(row=>row.status==='VOIDED' && row.payment_method==='CARD').payment_number);
  await page.getByRole('combobox',{name:'Payment method',exact:true}).selectOption('CASH'); await expect(page.locator('tbody tr')).toHaveCount(source.filter(row=>row.status==='VOIDED' && row.payment_method==='CASH').length);
  await page.getByRole('combobox',{name:'Status',exact:true}).selectOption('PAID'); await expect(page.locator('tbody tr')).toHaveCount(4);
  // Safe sandbox refund: local-only cash ledger, through the real protected endpoint.
  await page.locator('tbody tr').nth(3).getByRole('button',{name:'Refund',exact:true}).click();
  await expect(dialog.getByRole('textbox',{name:'Refund amount',exact:true})).toHaveValue('22.96');
  await dialog.getByRole('spinbutton',{name:`Refund quantity for ${f.product.product_name}`}).fill('1');
  await expect(dialog.getByRole('textbox',{name:'Refund amount',exact:true})).toHaveValue('11.48');
  await dialog.getByRole('spinbutton',{name:`Refund quantity for ${f.product.product_name}`}).fill('0');
  await dialog.getByRole('textbox',{name:'Refund amount',exact:true}).fill('1.25');
  await dialog.getByPlaceholder('Required refund reason').fill('Local sandbox QA refund only');
  await dialog.getByRole('textbox',{name:`Type ${seeds[3].payment_number} to confirm`}).fill(seeds[3].payment_number);
  await dialog.getByRole('button',{name:'Confirm Refund',exact:true}).click();
  await expect(async () => {
    const finished = await page.getByText('Refund recorded successfully.', { exact: true }).isVisible();
    const rejected = await dialog.getByRole('alert').isVisible();
    assert.ok(finished || rejected);
  }).toPass();
  if (await dialog.isVisible()) {
    const message = await dialog.getByRole('alert').textContent();
    assert.match(message, /active staff session required/i);
    const before = await f.admin(`/rest/v1/refunds?order_id=eq.${order.id}&select=id`);
    assert.equal(before.length,0,'Rejected admin refund must not write a refund');
    standaloneRefundBlocked = true;
    await page.keyboard.press('Escape');
    // Verify the same protected refund endpoint in its supported POS staff context.
    await pos('/functions/v1/staff-pin-session', 'POST', { staffId: f.staff.MANAGER.id, pin: f.staff.MANAGER.temporaryPin });
    await rpc('set_authenticated_terminal_staff_pin', { p_staff_id: f.staff.MANAGER.id, p_pin: f.staff.MANAGER.pin });
    await pos('/functions/v1/staff-pin-session', 'POST', { staffId: f.staff.MANAGER.id, pin: f.staff.MANAGER.pin });
    await pos('/functions/v1/payments/refund', 'POST', { orderId: order.id, reason: 'Local sandbox QA refund only', idempotencyKey: crypto.randomUUID(), amount: 1.25, items: [] });
    await page.getByRole('button',{name:'Refresh payments'}).click();
    await expect(page.locator('tbody tr')).toHaveCount(4);
  }
  const refunded=await f.admin(`/rest/v1/refunds?order_id=eq.${order.id}&select=id,amount,status`);
  assert.equal(refunded.length,1); assert.equal(Number(refunded[0].amount),1.25); assert.equal(refunded[0].status,'COMPLETED');
  await page.locator('tbody tr').nth(3).getByRole('button',{name:'Refund',exact:true}).click();
  await expect(dialog.getByRole('textbox',{name:'Refund amount',exact:true})).toHaveValue('21.71');
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Refund History',exact:true}).click();
  await expect(page.locator('tbody tr')).toHaveCount(1); await expect(page.locator('tbody')).toContainText('RM 1.25');
  await page.getByRole('button',{name:'Back to Payments',exact:true}).click(); await expect(page.locator('tbody tr')).toHaveCount(4);
  for (const width of [390,768,1440]) {
    await page.setViewportSize({width,height:900});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),'Payments page overflow');
    await page.screenshot({path:`/tmp/pos-payments-${width}.png`,fullPage:true});
  }
  assert.deepEqual(errors,[]);
  console.log((standaloneRefundBlocked ? 'PARTIALLY VERIFIED' : 'VERIFIED PASS') + ': authenticated local Payments list/source amounts, reference search, method/status filters, newest-first pagination, exact payment details, sandbox cash refund/remaining balance, refund history and responsive layout.');
  if (standaloneRefundBlocked) { console.error('VERIFIED FAIL: standalone admin refund is rejected by refund_pos_order → assign_refund_shift_context → require_shift_operational_context: ACTIVE_STAFF_SESSION_REQUIRED. Supported local POS-manager cash refund succeeded. Backend scope change required; no schema or backend changes made.'); process.exitCode=1; }
} catch (cause) { console.error('VERIFIED FAIL:',f.sanitize(cause.message)); process.exitCode=1; }
finally { await browser?.close(); await f.cleanup(); }
