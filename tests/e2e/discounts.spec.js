import { test, expect } from '@playwright/test';
test.use({ timezoneId: 'Asia/Kuala_Lumpur' });
async function setup(page, query = '', wait = true) {
  await page.addInitScript(() => { window.discountSaves = []; window.discountStatuses = []; window.discountDeletes = []; });
  await page.route('**/src/features/vouchers/promotionRepository*', route => route.fulfill({ contentType: 'application/javascript', body: `
    const records = [
      { id: 'a', name: 'Percentage offer', customer_description: 'Meals only', promotion_type: 'PERCENTAGE_DISCOUNT', discount_value: '12.50', status: 'ACTIVE', starts_at: '2026-12-02T00:00:00.123Z', ends_at: '2026-12-02T10:00:00.456Z', updated_at: '2026-12-01T00:00:00Z', targets: [] },
      { id: 'b', name: 'Fixed offer', customer_description: 'RM saving', promotion_type: 'FIXED_AMOUNT_DISCOUNT', discount_value: '150.00', status: 'DISABLED', updated_at: '2026-12-01T00:00:00Z', targets: [] },
      { id: 'c', name: 'Future offer', promotion_type: 'PERCENTAGE_DISCOUNT', discount_value: '10', status: 'SCHEDULED', starts_at: '2099-01-01T00:00:00Z', ends_at: '2099-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z', targets: [] }
    ];
    export async function listPromotions() { if (window.listError) throw Error('Promotion list unavailable'); return { data: window.empty ? [] : window.badList ? {} : records.map(row => ({ ...row })) }; }
    export async function fetchPromotionChoices() { return { data: { products: [{ id:'p', product_name:'Noodles' }], categories: [{ id:'c',name:'Meals' }], branches: [{ id:'b',name:'Outlet A' }] } }; }
    export function savePromotion(payload) {
      window.discountSaves.push(payload);
      if (window.saveError) return Promise.reject(Error('Save rejected by server'));
      if (window.nullSave) return Promise.resolve({ data: null });
      if (window.deferSave) return new Promise(resolve => window.releaseSave = () => resolve({ data: { ...payload, id: payload.id || 'new', updated_at: '2026-12-02T00:00:00Z' } }));
      const row = { ...payload, id: payload.id || 'new', updated_at: '2026-12-02T00:00:00Z' }; const index = records.findIndex(r => r.id === row.id); if (index < 0) records.push(row); else records[index] = row;
      return Promise.resolve({ data: row });
    }
    export async function setPromotionStatus(...args) { window.discountStatuses.push(args); records.find(row => row.id === args[0]).status = args[1]; return { data: {id:args[0],status:args[1]} }; }
    export async function deletePromotion(id) { window.discountDeletes.push(id); return { data: {action: 'DELETED'} }; }
  ` }));
  await page.route('**/src/services/organization.service*', route => route.fulfill({ contentType: 'application/javascript', body: `
    export async function listDiscountActivity() { if (window.activityError) throw Error('Activity unavailable'); return { data: [{id:'1', kind:'PROMOTION',label:'Offer',amount:'0.10',status:'APPLIED',created_at:'2026-12-02T00:00:00Z',order:{order_number:'ORD-1'}},{id:'2',kind:'PROMOTION',label:'Offer',amount:'0.20',status:'APPLIED',created_at:'2026-12-02T00:00:00Z'}] }; }
  ` }));
  await page.goto('/tests/e2e/discounts-harness.html' + query);
  if (wait && !query.includes('activity')) await expect(page.locator('tbody tr')).toHaveCount(3);
}
const row = (page, name) => page.getByRole('row').filter({ hasText: name });

test('list shows descriptions, percentage/fixed values and validity; scheduled filter exists', async ({ page }) => {
  await setup(page);
  await expect(row(page,'Percentage offer')).toContainText('Meals only');
  await expect(row(page,'Percentage offer')).toContainText('12.5%');
  await expect(row(page,'Fixed offer')).toContainText('RM 150.00');
  await expect(row(page,'Percentage offer')).toContainText('2026');
  await page.getByRole('combobox', {name:'Status',exact:true}).selectOption('SCHEDULED');
  await expect(page.locator('tbody tr')).toHaveCount(1); await expect(page.locator('tbody')).toContainText('Future offer');
});

test('switching fixed to percentage clears incompatible value', async ({ page }) => {
  await setup(page); await row(page,'Fixed offer').getByRole('button',{name:'Edit',exact:true}).click();
  await page.getByLabel('Rule',{exact:true}).selectOption('PERCENTAGE_DISCOUNT');
  await expect(page.getByLabel('Discount',{exact:true})).toHaveValue('');
});

test('invalid validity range and whitespace name never reach save', async ({ page }) => {
  await setup(page); await page.getByRole('button',{name:'Create promotion',exact:true}).click();
  await page.getByLabel('Name',{exact:true}).fill('   ');
  await page.getByLabel('Discount',{exact:true}).fill('5');
  await page.getByRole('button',{name:'Save promotion',exact:true}).click();
  await expect(page.getByRole('alert')).toContainText('name'); expect(await page.evaluate(()=>window.discountSaves.length)).toBe(0);
  await page.getByLabel('Name',{exact:true}).fill('Date test');
  await page.getByLabel('Starts',{exact:true}).fill('2026-12-03T10:00'); await page.getByLabel('Ends',{exact:true}).fill('2026-12-02T10:00');
  await page.getByRole('button',{name:'Save promotion',exact:true}).click();
  await expect(page.getByRole('alert')).toContainText('end'); expect(await page.evaluate(()=>window.discountSaves.length)).toBe(0);
});

test('editing preserves exact UTC dates and modifies only selected ID', async ({ page }) => {
  await setup(page); await row(page,'Percentage offer').getByRole('button',{name:'Edit',exact:true}).click();
  await expect(page.getByLabel('Starts',{exact:true})).toHaveValue('2026-12-02T08:00:00.123');
  await page.getByLabel('Name',{exact:true}).fill('Edited offer'); await page.getByRole('button',{name:'Save promotion',exact:true}).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await page.evaluate(()=>window.discountSaves[0])).toMatchObject({id:'a',starts_at:'2026-12-02T00:00:00.123Z',ends_at:'2026-12-02T10:00:00.456Z'});
  await expect(row(page,'Fixed offer')).toContainText('RM 150.00');
});

test('read-only role has no mutation controls', async ({ page }) => {
  await setup(page,'?readOnly');
  await expect(page.getByRole('button',{name:'Create promotion',exact:true})).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Edit',exact:true})).toHaveCount(0);
});

test('null save response remains an error and does not close editor', async ({ page }) => {
  await setup(page); await row(page,'Fixed offer').getByRole('button',{name:'Edit',exact:true}).click();
  await page.evaluate(()=>window.nullSave = true);
  await page.getByRole('button',{name:'Save promotion',exact:true}).click();
  await expect(page.getByRole('dialog')).toBeVisible(); await expect(page.getByRole('alert')).toBeVisible();
});

test('retry clears list errors and never renders an error as empty data', async ({ page }) => {
  await page.addInitScript(()=>window.listError = true);
  await setup(page, '', false);
  await expect(page.getByRole('alert')).toContainText('Promotion list unavailable');
  await expect(page.getByText('No promotions match these filters.')).toHaveCount(0);
  await page.evaluate(()=>window.listError=false); await page.getByRole('button',{name:'Retry',exact:true}).click();
  await expect(page.locator('tbody tr')).toHaveCount(3); await expect(page.getByRole('alert')).toHaveCount(0);
});

test('financial helper uses decimal half-up rounding and eligible amount/cap limits', async ({ page }) => {
  await setup(page);
  expect(await page.evaluate(()=>window.calculateDiscount({subtotal:'0.20',type:'PERCENTAGE',value:'72.50'}))).toBe(0.15);
  expect(await page.evaluate(()=>window.calculateDiscount({subtotal:'11.48',type:'FIXED_AMOUNT',value:'100'}))).toBe(11.48);
  expect(await page.evaluate(()=>window.calculateDiscount({subtotal:'100',type:'PERCENTAGE',value:'10',maximum:'0.59'}))).toBe(0.59);
});

test('activity failures show retry instead of a false zero/empty state', async ({ page }) => {
  await page.addInitScript(()=>window.activityError=true); await setup(page,'?activity');
  await expect(page.getByRole('alert')).toContainText('Activity unavailable');
  await expect(page.getByRole('button',{name:'Retry',exact:true})).toBeVisible();
  await page.evaluate(()=>window.activityError=false); await page.getByRole('button',{name:'Retry',exact:true}).click();
  await expect(page.locator('tbody tr')).toHaveCount(2); await expect(page.getByText('RM 0.30',{exact:true})).toBeVisible();
});

for (const [rule, invalid] of [
  ['PERCENTAGE_DISCOUNT', ['', '-0.01', '100.01', '1.001']],
  ['FIXED_AMOUNT_DISCOUNT', ['', '-0.01', '1.001', '10000000000']],
]) {
  test(`${rule} rejects missing, negative, excessive and over-precision amounts`, async ({ page }) => {
    await setup(page);
    await page.getByRole('button', { name: 'Create promotion', exact: true }).click();
    await page.getByLabel('Name', { exact: true }).fill('Financial boundaries');
    await page.getByLabel('Rule', { exact: true }).selectOption(rule);
    for (const value of invalid) {
      await page.getByLabel('Discount', { exact: true }).fill(value);
      await page.getByRole('button', { name: 'Save promotion', exact: true }).click();
      expect(await page.evaluate(() => window.discountSaves.length)).toBe(0);
      await expect(page.getByRole('dialog')).toBeVisible();
    }
    await page.getByLabel('Discount', { exact: true }).fill('0');
    await page.getByRole('button', { name: 'Save promotion', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(await page.evaluate(() => window.discountSaves[0].discount_value)).toBe('0');
  });
}

test('pending save prevents duplicate requests and failed save preserves draft for retry', async ({ page }) => {
  await setup(page);
  await row(page, 'Fixed offer').getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByLabel('Name', { exact: true }).fill('Preserved draft');
  await page.evaluate(() => window.saveError = true);
  await page.getByRole('button', { name: 'Save promotion', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Save rejected by server');
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Preserved draft');
  await page.evaluate(() => { window.saveError = false; window.deferSave = true; });
  await page.getByRole('dialog').locator('form').evaluate(form => {
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  await expect(page.getByRole('button', { name: 'Saving…', exact: true })).toBeDisabled();
  expect(await page.evaluate(() => window.discountSaves.length)).toBe(2); // Failed first attempt + one retry.
  await page.evaluate(() => window.releaseSave());
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('status changes carry the selected record revision and archive requires confirmation', async ({ page }) => {
  await setup(page);
  await row(page, 'Fixed offer').getByRole('button', { name: 'Enable', exact: true }).click();
  await expect(row(page, 'Fixed offer')).toContainText('ACTIVE');
  expect(await page.evaluate(() => window.discountStatuses)).toEqual([['b', 'ACTIVE', '2026-12-01T00:00:00Z']]);
  page.once('dialog', dialog => dialog.dismiss());
  await row(page, 'Fixed offer').getByRole('button', { name: 'Archive', exact: true }).click();
  expect(await page.evaluate(() => window.discountDeletes.length)).toBe(0);
  page.once('dialog', dialog => dialog.accept());
  await row(page, 'Fixed offer').getByRole('button', { name: 'Archive', exact: true }).click();
  await expect(page.getByText('Promotion deleted.', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => window.discountDeletes)).toEqual(['b']);
});

test('empty list and compact-screen editor remain usable', async ({ page }) => {
  await page.addInitScript(() => window.empty = true);
  await page.setViewportSize({ width: 360, height: 640 });
  await setup(page, '', false);
  await expect(page.getByText('No promotions match these filters.')).toBeVisible();
  await page.getByRole('button', { name: 'Create promotion', exact: true }).click();
  await page.getByLabel('Name', { exact: true }).fill('Small screen');
  await page.getByLabel('Discount', { exact: true }).fill('100');
  await page.getByRole('button', { name: 'Save promotion', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
