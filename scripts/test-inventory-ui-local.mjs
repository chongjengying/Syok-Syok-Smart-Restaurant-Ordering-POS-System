import { createPosAuditFixture } from './pos-audit-fixture-local.mjs';
import assert from 'node:assert/strict';
import { chromium, expect } from '@playwright/test';
import { getLocalSupabaseStatus } from './local-supabase-status.mjs';

const status = getLocalSupabaseStatus();
assert.ok(['127.0.0.1', 'localhost'].includes(new URL(status.API_URL).hostname));
const fixture = await createPosAuditFixture();
const email = fixture.email, password = fixture.password;
let userId, browser;
async function request(path, token, method = 'GET', body) {
  const response = await fetch(`${status.API_URL}${path}`, { method, headers: { apikey: status.ANON_KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Prefer: 'return=representation' }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { response, data: response.status === 204 ? null : await response.json() };
}
async function service(path, method = 'GET', body) {
  const result = await request(path, status.SERVICE_ROLE_KEY, method, body);
  assert.ok(result.response.ok, `Fixture request failed: ${method} (${result.response.status})`);
  return result.data;
}
try {
  userId = fixture.adminAuthId; const branch = fixture.branch;
  const login = await request('/auth/v1/token?grant_type=password', status.ANON_KEY, 'POST', { email, password });
  assert.ok(login.response.ok);
  const token = login.data.access_token;
  const branches = await request('/rest/v1/rpc/list_inventory_branches', token, 'POST', {});
  assert.ok(branches.response.ok && branches.data.some(item => item.id === branch.id));
  for (const rpc of ['list_inventory', 'get_inventory_report', 'list_inventory_products']) {
    const rejected = await request(`/rest/v1/rpc/${rpc}`, token, 'POST', { p_branch_id: crypto.randomUUID() });
    assert.equal(rejected.response.status, 403);
  }
  const anonSorted = await request('/rest/v1/rpc/list_inventory', status.ANON_KEY, 'POST', { p_branch_id: branch.id, p_search: null, p_low_stock_only: false, p_limit: 25, p_offset: 0, p_sort_by: 'product_name', p_sort_direction: 'asc' });
  assert.ok([401, 403].includes(anonSorted.response.status));
  const hidden = await request(`/rest/v1/inventory_items?id=eq.${crypto.randomUUID()}&select=id`, token);
  assert.ok(hidden.response.ok); assert.deepEqual(hidden.data, []);
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto('http://127.0.0.1:5173');
  await page.locator('#current-email').fill(email); await page.locator('#current-password').fill(password);
  await page.getByRole('button', { name: /sign in/i }).last().click();
  await page.locator('.admin-shell').waitFor({ timeout: 20000 });
  await page.goto('http://127.0.0.1:5173/admin#admin/inventory');
  await page.getByRole('heading', { name: 'Inventory', exact: true }).waitFor();
  await page.getByText('Stock Items', { exact: true }).waitFor();
  for (const [width, height] of [[1440, 1000], [768, 1024], [390, 844]]) {
    await page.setViewportSize({ width, height });
    const heading = page.getByRole('heading', { name: 'Inventory', exact: true });
    await heading.scrollIntoViewIfNeeded();
    const box = await heading.boundingBox();
    assert.ok(box && box.x >= 0 && box.x + box.width <= width);
    await page.screenshot({ path: `/tmp/pos-inventory-${width}.png`, fullPage: true });
  }
  await page.getByRole('button', { name: 'Opening Stock', exact: true }).click();
  const dialog = page.getByRole('dialog'); await dialog.waitFor();
  await dialog.getByRole('button', { name: 'Review adjustment', exact: true }).click();
  await dialog.getByRole('alert').waitFor();
  await page.screenshot({ path: '/tmp/pos-inventory-opening-390.png', fullPage: true });
  await dialog.getByLabel('Quantity', { exact: true }).fill('12.5');
  await dialog.getByLabel('Reason', { exact: true }).fill('Local S06 opening count');
  await dialog.getByRole('button', { name: 'Review adjustment' }).click();
  await expect(dialog.getByRole('region', { name: 'Adjustment review' })).toContainText('0 → 12.5');
  await dialog.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.locator('article')).toContainText('12.5');
  await page.locator('article').getByRole('button', { name: 'Adjust stock', exact: true }).click();
  await dialog.getByLabel('Quantity change', { exact: true }).fill('-2.5');
  await dialog.getByLabel('Reason', { exact: true }).fill('Local S06 stock count correction');
  await dialog.getByRole('button', { name: 'Review adjustment' }).click();
  await expect(dialog.getByRole('region', { name: 'Adjustment review' })).toContainText('12.5 → 10');
  await dialog.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.locator('article')).toContainText('10 UNIT');
  const stock = await fixture.rpc('list_inventory', { p_branch_id: branch.id });
  assert.equal(Number(stock.rows[0].stock_on_hand), 10);
  const movements = await fixture.rpc('get_inventory_history', { p_inventory_id: stock.rows[0].id });
  assert.equal(movements.length, 2);
  assert.ok(movements.every(movement => movement.created_by === fixture.adminAuthId));
  await page.getByRole('button', { name: `Stock history for ${fixture.product.product_name}`, exact: true }).click();
  await expect(dialog).toContainText('Local S06 opening count');
  await expect(dialog).toContainText('Local S06 stock count correction');
  await page.keyboard.press('Escape');
  await page.getByRole('combobox', { name: 'Sort by', exact: true }).selectOption('stock_on_hand');
  await page.getByRole('combobox', { name: 'Sort direction', exact: true }).selectOption('desc');
  await expect(page.locator('article')).toHaveCount(1);
  await page.getByLabel('Search', { exact: true }).fill('No matching S06 product');
  await expect(page.getByText('No inventory items found.', { exact: true })).toBeVisible();
  await page.getByLabel('Search', { exact: true }).fill('');
  await expect(page.locator('article')).toHaveCount(1);
  await page.getByLabel('Low stock only', { exact: true }).check();
  await expect(page.locator('article')).toHaveCount(0);
  await page.getByLabel('Low stock only', { exact: true }).uncheck();
  await expect(page.locator('article')).toHaveCount(1);
  assert.deepEqual(errors, []);
  console.log('VERIFIED PASS: real local Auth/API scope denials, inventory summary, opening/review/adjustment/history/actor, search/sort/low-stock filters on desktop/tablet/phone; isolated fixture retired');
} finally {
  await browser?.close();
  if (userId) {
    await fixture.cleanup();
  }
}
