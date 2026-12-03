import { test, expect } from '@playwright/test';

async function setup(page, query = '', waitForRows = true) {
  await page.route('**/src/repositories/inventory.repository*', route => route.fulfill({ contentType: 'application/javascript', body: `
    window.inventoryCalls = []; window.adjustments = [];
    const rows = Array.from({ length: 26 }, (_, i) => ({ id: 'i' + i, branch_id: 'a', product_id: 'p' + i, product_name: 'Product ' + String(i).padStart(2, '0'), product_code: 'SKU' + i, stock_on_hand: i, reorder_level: 3, unit: 'pcs', version: 1 }));
    export async function fetchInventoryBranches() { if (window.deferBranches) return new Promise(resolve => window.releaseBranches = () => resolve({ data: [{ id: 'a', name: 'Outlet A' }] })); if (window.branchError) throw Error('branches offline'); return { data: [{ id: 'a', name: 'Outlet A' }, { id: 'b', name: 'Outlet B' }] }; }
    export async function fetchInventory(branch, search, low, page, size, sort, direction) {
      window.inventoryCalls.push({ branch, search, low, page, sort, direction });
      if (window.listError) throw Error('offline');
      if (window.malformedList) return { data: { rows: null, total: 0 } };
      if (window.foreignRows) return { data: { rows: [{ ...rows[0], branch_id: 'b' }], total: 1 } };
      if (window.deferList) return new Promise(resolve => window.releaseList = () => resolve({ data: { rows: [rows[0]], total: 1 } }));
      let found = branch === 'a' ? rows.filter(row => (!search || row.product_name.includes(search) || row.product_code.includes(search)) && (!low || row.stock_on_hand <= row.reorder_level)) : [];
      if (window.shrink) found = found.slice(0, 1);
      found = [...found].sort((a,b) => sort === 'stock_on_hand' ? a.stock_on_hand-b.stock_on_hand : a.product_name.localeCompare(b.product_name));
      if (direction === 'desc') found.reverse();
      return { data: { rows: found.slice((page-1)*size,page*size), total: found.length } };
    }
    export async function fetchInventoryReport() { return { data: { itemCount: 26, quantity: 325, costValue: 650, lowStockCount: 4 } }; }
    export async function fetchInventoryProducts() { if (window.deferProducts) return new Promise(resolve => window.releaseProducts = () => resolve({ data: [{ id: 'late', product_name: 'Late product' }] })); if (window.productError) throw Error('offline'); return { data: window.noProducts ? [] : [{ id: 'new', product_name: 'New product' }] }; }
    export async function fetchInventoryHistory(id, page, size) {
      if (window.historyError) throw Error('offline');
      if (window.deferHistory) return new Promise(resolve => window.releaseHistory = () => resolve({ data: [{ id: 'late', reason: 'Late history', movement_type: 'PURCHASE', quantity_delta: 1, balance_after: 1, created_at: '2026-12-02T00:00:00Z' }] }));
      return { data: Array.from({ length: page === 1 ? size + 1 : 1 }, (_, i) => ({ id: page + '-' + i, reason: 'Movement ' + page + '-' + i, movement_type: 'PURCHASE', quantity_delta: 1, balance_after: 10, created_at: '2026-12-02T00:00:00Z' })) };
    }
    const savedAdjustment = input => {
      const item = { id: 'saved', branch_id: input.branchId || input.sourceBranchId, product_id: input.productId, stock_on_hand: 10, version: 2 };
      const data = { item, movement: { id: 'movement' } };
      return { data: input.destinationBranchId ? { source: data, destination: { item: { ...item, branch_id: input.destinationBranchId } } } : data };
    };
    export function persistInventoryAdjustment(input) {
      window.adjustments.push(input);
      if (window.adjustError) return Promise.reject(Error('offline'));
      if (window.emptyAdjustment) return Promise.resolve({ data: null });
      if (window.deferAdjustment) return new Promise(resolve => window.releaseAdjustment = () => resolve(savedAdjustment(input)));
      return Promise.resolve(savedAdjustment(input));
    }
    export const persistInventoryTransfer = persistInventoryAdjustment;
  ` }));
  await page.goto('/tests/e2e/inventory-harness.html' + query);
  if (waitForRows) await expect(page.locator('article')).toHaveCount(25);
}

test('stock, product/branch filters, low stock, server sort and list pagination', async ({ page }) => {
  await setup(page);
  await expect(page.locator('article').first()).toContainText('0 pcs');
  await expect(page.locator('article').first()).toContainText('Out of stock');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.locator('article')).toHaveCount(1);
  await expect(page.locator('article')).toContainText('Product 25');
  await page.getByRole('combobox', { name: 'Sort by', exact: true }).selectOption('stock_on_hand');
  await page.getByLabel('Sort direction').selectOption('desc');
  await expect(page.locator('article').first()).toContainText('Product 25');
  await expect.poll(() => page.evaluate(() => window.inventoryCalls.at(-1))).toMatchObject({ page: 1, sort: 'stock_on_hand', direction: 'desc' });
  await page.getByLabel('Search', { exact: true }).fill('SKU2');
  await expect(page.locator('article')).toHaveCount(7);
  await page.getByLabel('Low Stock Only').check();
  await expect(page.locator('article')).toHaveCount(1);
  await page.getByRole('combobox', { name: 'Branch', exact: true }).selectOption('b');
  await expect(page.locator('article')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.inventoryCalls.at(-1).branch)).toBe('b');
});

test('quantity validation, review, double-submit protection and success', async ({ page }) => {
  await setup(page);
  await page.locator('article').nth(10).getByRole('button', { name: 'Adjust Stock' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Reason', { exact: true }).fill('Stock count correction');
  for (const value of ['0', 'NaN', '1.0001', '-11', '0x10', '1e3']) {
    await dialog.getByLabel('Quantity Change').fill(value);
    await dialog.getByRole('button', { name: 'Review adjustment' }).click();
    await expect(dialog.getByRole('alert')).toBeVisible();
  }
  await dialog.getByLabel('Movement Type').selectOption('WASTE');
  await dialog.getByLabel('Quantity Change').fill('1');
  await dialog.getByRole('button', { name: 'Review adjustment' }).click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  await dialog.getByLabel('Quantity Change').fill('-1.125');
  await dialog.getByRole('button', { name: 'Review adjustment' }).click();
  await expect(dialog.getByRole('region', { name: 'Adjustment review' })).toContainText('10 → 8.875');
  expect(await page.evaluate(() => window.adjustments.length)).toBe(0);
  await page.evaluate(() => window.deferAdjustment = true);
  await dialog.getByRole('button', { name: 'Confirm', exact: true }).dblclick();
  await expect.poll(() => page.evaluate(() => window.adjustments.length)).toBe(1);
  await page.keyboard.press('Escape'); await expect(dialog).toBeVisible();
  await page.evaluate(() => window.releaseAdjustment());
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole('status')).toContainText('Stock adjustment saved');
});

test('failed adjustment retry preserves payload and idempotency key', async ({ page }) => {
  await setup(page);
  await page.getByRole('button', { name: 'Opening Stock', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Quantity', { exact: true }).fill('5');
  await dialog.getByLabel('Reason', { exact: true }).fill('Opening count');
  await dialog.getByRole('button', { name: 'Review adjustment' }).click();
  await page.evaluate(() => window.adjustError = true);
  await dialog.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText('Retry the same request');
  await expect(dialog.getByLabel('Quantity', { exact: true })).toBeDisabled();
  await page.evaluate(() => window.adjustError = false);
  await dialog.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  const calls = await page.evaluate(() => window.adjustments);
  expect(calls).toHaveLength(2); expect(calls[0]).toEqual(calls[1]);
});

test('history pagination, network retry and late response isolation', async ({ page }) => {
  await setup(page);
  await page.getByRole('button', { name: 'Stock history for Product 00', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Stock History' });
  await expect(dialog.getByText('Movement 1-24', { exact: true })).toBeVisible();
  await expect(dialog.getByText('Movement 1-25', { exact: true })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Next movements' }).click();
  await expect(dialog.getByText('Movement 2-0', { exact: true })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Next movements' })).toBeDisabled();
  await page.evaluate(() => window.historyError = true);
  await dialog.getByRole('button', { name: 'Previous movements' }).click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  await expect(dialog.getByText('No stock movements')).toHaveCount(0);
  await page.evaluate(() => window.historyError = false);
  await dialog.getByRole('button', { name: 'Retry history' }).click();
  await expect(dialog.getByText('Movement 1-0', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.deferHistory = true);
  await page.getByRole('button', { name: 'Stock history for Product 00', exact: true }).click();
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.deferHistory = false);
  await page.getByRole('button', { name: 'Stock history for Product 01', exact: true }).click();
  await expect(dialog.getByText('Movement 1-0', { exact: true })).toBeVisible();
  await page.evaluate(() => window.releaseHistory());
  await expect(dialog.getByText('Late history')).toHaveCount(0);
});

test('list failure recovery, disappearing last page and stale list isolation', async ({ page }) => {
  await setup(page);
  await page.evaluate(() => window.listError = true);
  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByText('No inventory')).toHaveCount(0);
  await page.evaluate(() => window.listError = false);
  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
  await expect(page.locator('article')).toHaveCount(25);
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.locator('article')).toHaveCount(1);
  await page.evaluate(() => window.shrink = true);
  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
  await expect(page.locator('article')).toContainText('Product 00');
  await expect(page.getByRole('button', { name: 'Previous', exact: true })).toBeDisabled();
  await page.evaluate(() => window.deferList = true);
  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
  await expect.poll(() => page.evaluate(() => Boolean(window.releaseList))).toBe(true);
  await page.evaluate(() => window.deferList = false);
  await page.getByRole('combobox', { name: 'Branch', exact: true }).selectOption('b');
  await expect(page.getByRole('status')).toHaveCount(0);
  await page.evaluate(() => window.releaseList());
  await expect(page.locator('article')).toHaveCount(0);
});

test('read-only permissions and responsive layout', async ({ page }, testInfo) => {
  await setup(page, '?readOnly');
  await expect(page.getByRole('button', { name: 'Opening Stock', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Adjust Stock', exact: true })).toHaveCount(0);
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath('inventory-' + width + '.png'), fullPage: true });
  }
});

test('opening picker network/empty states and branch-list retry recover', async ({ page }) => {
  await setup(page);
  await page.evaluate(() => window.productError = true);
  await page.getByRole('button', { name: 'Opening Stock', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('alert')).toContainText('Unable to load products');
  await expect(dialog.getByRole('button', { name: 'Review adjustment' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await page.evaluate(() => { window.productError = false; window.noProducts = true; });
  await page.getByRole('button', { name: 'Opening Stock', exact: true }).click();
  await expect(dialog.getByRole('status')).toContainText('already have stock records');
  await expect(dialog.getByRole('button', { name: 'Review adjustment' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await page.addInitScript(() => window.branchError = true);
  await page.reload();
  await expect(page.getByRole('alert')).toContainText('Unable to load branches');
  await page.evaluate(() => window.branchError = false);
  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
  await expect(page.locator('article')).toHaveCount(25);
});

test('transfer requires destination, reviews deduction and sends paired transfer API', async ({ page }) => {
  await setup(page);
  await page.locator('article').nth(10).getByRole('button', { name: 'Adjust Stock' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Movement Type').selectOption('TRANSFER');
  await dialog.getByLabel('Quantity', { exact: true }).fill('3');
  await dialog.getByLabel('Reason', { exact: true }).fill('Outlet replenishment');
  await dialog.getByRole('button', { name: 'Review adjustment' }).click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  await dialog.getByRole('combobox', { name: 'Destination Branch' }).selectOption('b');
  await dialog.getByRole('button', { name: 'Review adjustment' }).click();
  await expect(dialog.getByRole('region', { name: 'Adjustment review' })).toContainText('10 → 7');
  await dialog.getByRole('button', { name: 'Edit adjustment' }).click();
  await dialog.getByLabel('Quantity', { exact: true }).fill('2');
  await dialog.getByRole('button', { name: 'Review adjustment' }).click();
  await dialog.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  expect(await page.evaluate(() => window.adjustments[0])).toMatchObject({ sourceBranchId: 'a', destinationBranchId: 'b', quantity: 2, productId: 'p10' });
});

test('zero stock has distinct out-of-stock status and history gives branch, unit and balances', async ({ page }) => {
  await setup(page);
  await expect(page.locator('article').first()).toContainText('Out of stock');
  await expect(page.locator('article').nth(3)).toContainText('Low stock');
  await expect(page.locator('article').nth(4)).not.toContainText('Low stock');
  await page.getByRole('button', { name: 'Stock history for Product 00', exact: true }).click();
  const d = page.getByRole('dialog', { name: 'Stock History' });
  await expect(d).toContainText('Outlet A'); await expect(d).toContainText('SKU0');
  await expect(d).toContainText('9 → 10 pcs');
});

test('large quantity and balance overflow are rejected before review', async ({ page }) => {
  await setup(page);
  await page.locator('article').nth(10).getByRole('button', { name: 'Adjust Stock' }).click();
  const d = page.getByRole('dialog'); await d.getByLabel('Reason', { exact: true }).fill('Stock count');
  for (const quantity of ['100000000000', '99999999999.999']) {
    await d.getByLabel('Quantity Change').fill(quantity);
    await d.getByRole('button', { name: 'Review adjustment' }).click();
    await expect(d.getByRole('alert')).toContainText('maximum');
    await expect(d.getByRole('region', { name: 'Adjustment review' })).toHaveCount(0);
  }
  expect(await page.evaluate(() => window.adjustments.length)).toBe(0);
});

test('malformed and wrong-branch responses are errors and never render stock', async ({ page }) => {
  await setup(page);
  for (const flag of ['malformedList','foreignRows']) {
    await page.evaluate(flag => { window.malformedList = false; window.foreignRows = false; window[flag] = true; }, flag);
    await page.getByRole('button', { name: 'Refresh', exact: true }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page.locator('article')).toHaveCount(0);
    await expect(page.getByText('No inventory items found.', { exact: true })).toHaveCount(0);
  }
});

test('missing mutation response does not claim a saved adjustment', async ({ page }) => {
  await setup(page);
  await page.locator('article').nth(10).getByRole('button', { name: 'Adjust Stock' }).click();
  const d = page.getByRole('dialog');
  await d.getByLabel('Quantity Change').fill('1'); await d.getByLabel('Reason', { exact: true }).fill('Stock count');
  await d.getByRole('button', { name: 'Review adjustment' }).click();
  await page.evaluate(() => window.emptyAdjustment = true);
  await d.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(d.getByRole('alert')).toBeVisible(); await expect(d).toBeVisible();
  await expect(page.getByText('Stock adjustment saved.', { exact: true })).toHaveCount(0);
});

test('opening stock product loading can be cancelled and late response stays isolated', async ({ page }) => {
  await setup(page); await page.evaluate(() => window.deferProducts = true);
  await page.getByRole('button', { name: 'Opening Stock', exact: true }).click();
  await expect.poll(() => page.evaluate(() => Boolean(window.releaseProducts))).toBe(true);
  await page.keyboard.press('Escape'); await expect(page.getByRole('dialog')).not.toBeVisible();
  await page.evaluate(() => window.deferProducts = false);
  await page.getByRole('button', { name: 'Opening Stock', exact: true }).click();
  await expect(page.getByRole('option', { name: 'New product', exact: true })).toBeAttached();
  await page.evaluate(() => window.releaseProducts());
  await expect(page.getByRole('option', { name: 'Late product', exact: true })).toHaveCount(0);
});

test('first/last navigation and filter reset use real query state', async ({ page }) => {
  await setup(page);
  await page.getByRole('button', { name: 'Last', exact: true }).click(); await expect(page.locator('article')).toHaveCount(1);
  await page.getByRole('button', { name: 'First', exact: true }).click(); await expect(page.locator('article')).toHaveCount(25);
  await page.getByLabel('Search', { exact: true }).fill('SKU2'); await page.getByLabel('Low stock only').check();
  await expect(page.locator('article')).toHaveCount(1);
  await page.getByRole('button', { name: 'Reset filters', exact: true }).click();
  await expect(page.getByLabel('Search', { exact: true })).toHaveValue(''); await expect(page.getByLabel('Low stock only')).not.toBeChecked();
  await expect(page.locator('article')).toHaveCount(25);
});

test('branch initialization remains loading while its request is pending', async ({ page }) => {
  await page.addInitScript(() => window.deferBranches = true);
  await setup(page, '', false);
  await expect.poll(() => page.evaluate(() => Boolean(window.releaseBranches))).toBe(true);
  // The list debounce expires before the branch response in this scenario.
  await page.waitForTimeout(300);
  await expect(page.getByRole('status')).toBeVisible();
  await expect(page.getByText('No inventory items found.', { exact: true })).toHaveCount(0);
  await page.evaluate(() => window.releaseBranches());
  await expect(page.locator('article')).toHaveCount(25);
});
