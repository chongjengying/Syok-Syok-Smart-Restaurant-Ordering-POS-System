import assert from 'node:assert/strict';
import { chromium, expect } from '@playwright/test';
import { createPosAuditFixture, getLocalPosAppOrigin } from './pos-audit-fixture-local.mjs';

// Isolated local identities and test-only orders; never connects to staging.
const origin = await getLocalPosAppOrigin();
const f = await createPosAuditFixture();
let browser;
const cents = value => Math.round(Number(value) * 100);
const pass = text => console.log('VERIFIED PASS: ' + text);
try {
  browser = await chromium.launch();
  const page = await browser.newPage({ timezoneId: 'Asia/Kuala_Lumpur', viewport: { width: 844, height: 390 } });
  await page.goto(origin + '/admin');
  await page.locator('#current-email').fill(f.email);
  await page.locator('#current-password').fill(f.password);
  await page.getByRole('button', { name: /sign in/i }).last().click();
  await page.locator('.admin-shell').waitFor();
  await page.goto(origin + '/admin#admin/promotions');
  await expect(page.getByText('No promotions match these filters.')).toBeVisible();
  await page.getByRole('button', { name: 'Create promotion', exact: true }).click();
  await page.getByLabel('Name', { exact: true }).fill('Local percentage');
  await page.getByLabel('Customer description', { exact: true }).fill('Eligible meals only');
  await page.getByLabel('Discount', { exact: true }).fill('72.50');
  await page.getByLabel('Publication status', { exact: true }).selectOption('ACTIVE');
  await page.getByLabel('Starts', { exact: true }).fill('2020-01-01T00:00');
  await page.getByLabel('Ends', { exact: true }).fill('2099-12-31T23:59');
  await page.getByRole('button', { name: 'Save promotion', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.reload();
  let row = page.getByRole('row').filter({ hasText: 'Local percentage' });
  await expect(row).toContainText('72.5%');
  await expect(row).toContainText('Eligible meals only');
  const [created] = await f.admin('/rest/v1/promotions?name=eq.Local%20percentage&select=*');
  assert.equal(created.starts_at, '2019-12-31T16:00:00+00:00');
  assert.equal(created.ends_at, '2099-12-31T15:59:00+00:00');
  await row.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(page.getByLabel('Starts', { exact: true })).toHaveValue('2020-01-01T00:00');
  await page.getByLabel('Rule', { exact: true }).selectOption('FIXED_AMOUNT_DISCOUNT');
  await expect(page.getByLabel('Discount', { exact: true })).toHaveValue('');
  await page.getByLabel('Discount', { exact: true }).fill('1.25');
  await page.getByRole('button', { name: 'Save promotion', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.reload();
  await expect(row).toContainText('RM 1.25');
  await row.getByRole('button', { name: 'Disable', exact: true }).click();
  await expect(row).toContainText('DISABLED');
  await page.reload();
  await expect(row).toContainText('DISABLED');
  page.once('dialog', dialog => dialog.dismiss());
  await row.getByRole('button', { name: 'Archive', exact: true }).click();
  await expect(row).toBeVisible();
  page.once('dialog', dialog => dialog.accept());
  await row.getByRole('button', { name: 'Archive', exact: true }).click();
  await expect(page.getByText('Promotion deleted.', { exact: true })).toBeVisible();
  assert.equal((await f.admin('/rest/v1/promotions?id=eq.' + created.id + '&select=id')).length, 0);
  pass('Real browser create/edit/type switch, RM display, Malaysia dates, refresh, status and confirmed unused deletion');

  const management = await f.rpc('get_branch_management', { p_branch_id: f.branch.id });
  await f.rpc('save_branch_configuration', { p_branch_id: f.branch.id, p_expected_revision: management.branch.revision, p_patch: { tax_enabled: false, service_charge_enabled: false } });
  const [small] = await f.service('/rest/v1/products', 'POST', { category_id: f.category.id, company_id: f.company.id, branch_id: f.branch.id, product_name: 'Discount rounding fixture', sell_price: 0.20, cost_price: 0, status: true, is_available: true });
  const auth = await f.request('/auth/v1/signup', { token: f.local.ANON_KEY, method: 'POST', body: {} });
  f.secrets.push(auth.access_token, auth.refresh_token);
  const device = crypto.randomUUID() + crypto.randomUUID();
  const activated = await f.request('/rest/v1/rpc/activate_terminal_with_code', { token: auth.access_token, method: 'POST', body: { p_code: f.activation.code, p_device_identifier: device, p_device_name: 'Discount QA fixture' } });
  f.secrets.push(activated.terminalCredential);
  const pos = (path, method = 'POST', body, expected) => f.request(path, { token: auth.access_token, proof: activated.terminalCredential, method, body, expected });
  const rpc = (name, body, expected) => pos('/rest/v1/rpc/' + name, 'POST', body, expected);
  await rpc('resolve_authenticated_terminal', { p_device_identifier: device });
  await pos('/functions/v1/staff-pin-session', 'POST', { staffId: f.staff.CASHIER.id, pin: f.staff.CASHIER.temporaryPin });
  await rpc('set_authenticated_terminal_staff_pin', { p_staff_id: f.staff.CASHIER.id, p_pin: f.staff.CASHIER.pin });
  await pos('/functions/v1/staff-pin-session', 'POST', { staffId: f.staff.CASHIER.id, pin: f.staff.CASHIER.pin });
  await rpc('open_cashier_shift', { p_opening_float: 0 });
  const base = { name: 'Discount financial fixture', promotion_type: 'PERCENTAGE_DISCOUNT', discount_value: 72.5, status: 'ACTIVE', branch_id: f.branch.id, days_of_week: [] };
  const save = (patch = {}, targets = []) => f.rpc('save_admin_promotion', { p_id: null, p_payload: { ...base, ...patch }, p_targets: targets });
  const order = async (items = [{ productId: small.id, quantity: 1 }]) => (await pos('/functions/v1/orders', 'POST', { items: items.map(item => ({ ...item, optionIds: [], serviceMode: 'TAKEAWAY' })), paymentMethod: 'CASH', diningMode: 'takeaway', idempotencyKey: crypto.randomUUID() })).data;
  const disable = promotion => f.admin('/rest/v1/promotions?id=eq.' + promotion.id, 'PATCH', { status: 'DISABLED' });
  const malaysiaNow = new Date();
  const weekday = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].indexOf(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kuala_Lumpur', weekday: 'short' }).format(malaysiaNow));
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kuala_Lumpur', hour: '2-digit', hourCycle: 'h23' }).format(malaysiaNow));
  for (const scenario of [
    { name: 'percentage half-cent rounds up', patch: {}, expected: 15 },
    { name: 'zero percentage', patch: { discount_value: 0 }, expected: 0 },
    { name: '100 percent', patch: { discount_value: 100 }, expected: 20 },
    { name: 'fixed capped at eligible subtotal', patch: { promotion_type: 'FIXED_AMOUNT_DISCOUNT', discount_value: 9999999999.99 }, expected: 20 },
    { name: 'maximum cap', patch: { max_discount: 0.03 }, expected: 3 },
    { name: 'minimum spend', patch: { minimum_spend: 1 }, expected: 0 },
    { name: 'disabled', patch: { status: 'DISABLED' }, expected: 0 },
    { name: 'scheduled', patch: { status: 'SCHEDULED' }, expected: 0 },
    { name: 'future active', patch: { starts_at: '2099-01-01T00:00:00Z' }, expected: 0 },
    { name: 'expired active', patch: { ends_at: '2020-01-01T00:00:00Z' }, expected: 0 },
    { name: 'draft', patch: { status: 'DRAFT' }, expected: 0 },
    { name: 'same-day active window', patch: { starts_at: new Date(malaysiaNow.getTime()-60000).toISOString(), ends_at: new Date(malaysiaNow.getTime()+3600000).toISOString() }, expected: 15 },
    { name: 'outside Malaysia weekday', patch: { days_of_week: [(weekday+1)%7] }, expected: 0 },
    { name: 'outside Malaysia daily window', patch: { start_time: hour<12?'18:00':'06:00', end_time: hour<12?'19:00':'07:00' }, expected: 0 },
  ]) {
    const promotion = await save(scenario.patch);
    const actual = await order();
    assert.equal(cents(actual.discount), scenario.expected, scenario.name);
    assert.equal(cents(actual.total), 20 - scenario.expected, scenario.name + ' payable');
    await disable(promotion);
    pass('Authoritative checkout: ' + scenario.name);
  }
  const stackOne = await save({ discount_value: 10, stackable_with_promotions: true });
  const stackTwo = await save({ discount_value: 20, stackable_with_promotions: true });
  assert.equal(cents((await order()).discount), 6, 'Both stackable percentages use the eligible subtotal');
  await disable(stackOne); await disable(stackTwo);
  const [otherCategory] = await f.service('/rest/v1/categories', 'POST', { name: 'Ineligible category', company_id: f.company.id, branch_id: f.branch.id, status: true });
  const [otherProduct] = await f.service('/rest/v1/products', 'POST', { category_id: otherCategory.id, company_id: f.company.id, branch_id: f.branch.id, product_name: 'Ineligible product', sell_price: 10, cost_price: 0, status: true, is_available: true });
  const categoryOffer = await save({ promotion_type: 'CATEGORY_PERCENTAGE_DISCOUNT', discount_value: 10 }, [{ target_type: 'CATEGORY', category_id: f.category.id }]);
  assert.equal(cents((await order([{ productId: small.id, quantity: 1 }, { productId: otherProduct.id, quantity: 1 }])).discount), 2);
  await disable(categoryOffer);
  pass('Stacking rules and category-specific eligible subtotal');
  const targeted = await save({ promotion_type: 'ITEM_PERCENTAGE_DISCOUNT', discount_value: 10 }, [{ target_type: 'PRODUCT', product_id: small.id }]);
  const selected = await order([{ productId: small.id, quantity: 1 }, { productId: f.product.id, quantity: 1 }]);
  assert.equal(cents(selected.subtotal), 2020); assert.equal(cents(selected.discount), 2); assert.equal(cents(selected.total), 2018);
  // Pay only this isolated fixture using the internal local cash ledger.
  await rpc('complete_pos_payment', { p_order_id: selected.id, p_payment_method: 'CASH', p_requested_amount: selected.total, p_idempotency_key: crypto.randomUUID(), p_provider_id: null, p_payment_reference: null, p_received_amount: selected.total });
  const before = await f.rpc('get_pos_receipt', { p_order_id: selected.id });
  const archived = await f.rpc('archive_promotion_admin', { p_promotion_id: targeted.id });
  assert.equal(archived.action, 'ARCHIVED');
  assert.deepEqual(await f.rpc('get_pos_receipt', { p_order_id: selected.id }), before);
  assert.equal(cents((await order()).discount), 0);
  pass('Product eligibility, paid discount/receipt history preserved on archive, and archived discount excluded');

  for (const patch of [{ discount_value: -1 }, { discount_value: 100.01 }, { starts_at: '2030-01-02T00:00:00Z', ends_at: '2030-01-01T00:00:00Z' }]) {
    await f.admin('/rest/v1/rpc/save_admin_promotion', 'POST', { p_id: null, p_payload: { ...base, ...patch }, p_targets: [] }, [400, 403]);
  }
  const stale = await save();
  await f.rpc('save_admin_promotion', { p_id: stale.id, p_payload: { ...base, name: 'Current revision' }, p_targets: [], p_expected_updated_at: stale.updated_at });
  const conflict = await f.admin('/rest/v1/rpc/save_admin_promotion', 'POST', { p_id: stale.id, p_payload: { ...base, name: 'Stale overwrite' }, p_targets: [], p_expected_updated_at: stale.updated_at }, 400);
  assert.match(conflict.message, /PROMOTION_CHANGED_REFRESH_REQUIRED/);
  const denied = await rpc('save_admin_promotion', { p_id: null, p_payload: base, p_targets: [] }, [400, 403]);
  assert.match(denied.message, /INSUFFICIENT_PERMISSION/);
  pass('Backend rejects negative/over-100/date-range values, stale edits and unauthorized cashier mutation');
  // Monetary precision must be validated before NUMERIC(12,2) can round it.
  const precisionFailures = [];
  for (const value of [-0.001, 1.001]) {
    const response = await f.admin('/rest/v1/rpc/save_admin_promotion', 'POST', { p_id: null, p_payload: { ...base, discount_value: value }, p_targets: [] }, [200, 400]);
    if (response.id) {
      precisionFailures.push({ input: value, stored: response.discount_value });
      await disable(response);
    }
  }
  assert.deepEqual(precisionFailures, [], 'Backend accepted and rounded invalid raw discount values: ' + JSON.stringify(precisionFailures));
  pass('Backend rejects sub-cent negative and excessive-precision discount values');
} catch (error) {
  console.error('VERIFIED FAIL: ' + f.sanitize(error.message));
  process.exitCode = 1;
} finally {
  await browser?.close();
  await f.cleanup();
}
