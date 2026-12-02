import { test, expect } from '@playwright/test';

async function setup(page, query = '') {
  await page.addInitScript(() => { window.orderQueries = []; window.detailRequests = []; window.voidCalls = []; });
  await page.route('**/src/repositories/admin.repository*', route => route.fulfill({ contentType: 'application/javascript', body: `
    const rows = Array.from({ length: 26 }, (_, i) => ({ id: String(i + 1), order_number: 'QA-' + (i + 1),
      status: i === 1 ? 'COMPLETED' : 'CONFIRMED', payment_status: i === 1 ? 'PAID' : 'UNPAID',
      dining_mode: i === 1 ? 'takeaway' : 'dine-in', table_number: '001', staff_name: 'QA Cashier',
      subtotal: 9.90, discount: 0, tax: 0.59, service_charge: 0.99, total: 11.48, created_at: '2026-12-02T02:00:00Z' }));
    export async function fetchAdminOrders(filters) {
      window.orderQueries.push(filters);
      if (window.emptyList) return { data: { rows: [], total: 0 } };
      if (window.listError) return { error: { message: 'Controlled list failure' } };
      let found = rows.filter(row => (!filters.search || row.order_number === filters.search) &&
        (!filters.status || row.status === filters.status) && (!filters.paymentStatus || row.payment_status === filters.paymentStatus) &&
        (!filters.diningMode || row.dining_mode === filters.diningMode) &&
        (!filters.dateFrom || filters.dateFrom <= '2026-12-02') && (!filters.dateTo || filters.dateTo >= '2026-12-02'));
      return { data: { rows: found.slice((filters.page - 1) * 25, filters.page * 25), total: found.length } };
    }
    export async function fetchAdminPayments(filters) { return { data: { rows: [{ id: filters.search || 'payment', amount: 11.48 }], total: 1 } }; }
    export async function fetchAuditLogs(filters) { return { data: [{ id: filters.search || 'audit', action: 'QA' }] }; }
    export async function fetchAdminReport() { return { data: [] }; }
  ` }));
  await page.route('**/src/services/order.service*', route => route.fulfill({ contentType: 'application/javascript', body: `
    const detail = id => ({ id, orderNumber: 'QA-' + id, status: id === '2' ? 'COMPLETED' : 'CONFIRMED',
      paymentStatus: id === '2' ? 'PAID' : 'UNPAID', currencyCode: 'MYR', subtotal: 9.90, discount: 0,
      tax: 0.59, serviceCharge: 0.99, total: 11.48, rounding: 0,
      items: [{ id: 'item-' + id, name: 'Noodles ' + id, quantity: 1, subtotal: 9.90,
        options: [{ id: 'option', groupName: 'Spice', name: 'Mild', totalPrice: 0 }], specialRequest: 'No onions' }],
      statusHistory: [{ id: 'history', newStatus: 'CONFIRMED', changedAt: '2026-12-02T02:00:00Z', notes: 'Order placed' }] });
    export function getOrder(id) {
      if (window.deferDetails) return new Promise(resolve => window.detailRequests.push({ id, resolve: () => resolve({ data: detail(id) }) }));
      if (window.detailError) return Promise.reject(new Error('Controlled detail failure'));
      return Promise.resolve({ data: detail(id) });
    }
    export async function listOrderVoidApprovers() {
      if (window.approverError) throw new Error('Controlled approver failure');
      return { data: [{ id: 'manager', name: 'QA Manager', role: 'Manager' }] };
    }
    export function voidOrderWithManagerApproval(id, managerId, pin, reason) {
      window.voidCalls.push({ id, managerId, reason }); // Do not retain PINs in test evidence.
      if (window.throwVoid) return Promise.reject(new Error('Controlled void failure'));
      return new Promise(resolve => { window.resolveVoid = () => resolve(window.voidError ? { error: { message: 'Controlled approval failure' } } : { data: {} }); });
    }
  ` }));
  await page.goto('/tests/e2e/admin-orders-harness.html' + query + '#admin/orders');
  if (!query.includes('probe')) await expect(page.locator('tbody tr')).toHaveCount(25);
}

test('list, search, payment/status/mode/date filters, pagination and history', async ({ page }) => {
  await setup(page);
  await expect(page.getByRole('heading', { name: 'Orders', exact: true })).toBeVisible();
  await expect(page.locator('tbody tr').first()).toContainText('RM 11.48');
  await expect(page.locator('tbody tr').nth(1)).toContainText('COMPLETED');
  await expect(page.getByRole('button', { name: 'Previous', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(page.locator('tbody')).toContainText('QA-26');
  await expect(page.getByRole('button', { name: 'Next', exact: true })).toBeDisabled();
  await page.getByLabel('Search orders').fill('QA-2');
  await expect(page.locator('tbody')).toContainText('QA-2');
  await expect(page.getByText('Page 1', { exact: true })).toBeVisible();
  await page.getByLabel('Search orders').fill('');
  await page.getByLabel('Status', { exact: true }).selectOption('COMPLETED');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await page.getByLabel('Payment status', { exact: true }).selectOption('PAID');
  await page.getByLabel('Dining mode').selectOption('takeaway');
  await page.getByLabel('From date').fill('2026-12-02');
  await page.getByLabel('To date').fill('2026-12-02');
  await expect.poll(() => page.evaluate(() => window.orderQueries.at(-1))).toMatchObject({ status: 'COMPLETED', paymentStatus: 'PAID', diningMode: 'takeaway', dateFrom: '2026-12-02', dateTo: '2026-12-02', page: 1 });
  await page.getByLabel('Search orders').fill('missing');
  await expect(page.getByText('No orders found.', { exact: true })).toBeVisible();
  await page.goBack();
  await expect(page.getByLabel('To date')).toHaveValue('');
});

test('keyboard details include modifiers, notes and unchanged 9.90 + .59 + .99 total', async ({ page }, testInfo) => {
  await setup(page);
  const order = page.getByRole('button', { name: 'QA-1', exact: true });
  await order.focus(); await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'QA-1', exact: true });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Noodles 1');
  await expect(dialog).toContainText('Spice: Mild');
  await expect(dialog).toContainText('No onions');
  const summary = dialog.getByRole('region', { name: 'Price summary' });
  await expect(summary).toContainText(/9.90/); await expect(summary).toContainText(/0.59/);
  await expect(summary).toContainText(/0.99/); await expect(summary).toContainText(/11.48/);
  await page.screenshot({ path: testInfo.outputPath('order-details.png') });
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0); await expect(order).toBeFocused();
});

test('late order detail cannot overwrite a different selected order', async ({ page }) => {
  await setup(page);
  await page.evaluate(() => { window.deferDetails = true; });
  await page.getByRole('cell', { name: 'QA-1', exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.detailRequests.length)).toBe(1);
  await page.getByRole('button', { name: 'Close order details' }).click();
  await page.getByRole('cell', { name: 'QA-2', exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.detailRequests.length)).toBe(2);
  await page.evaluate(() => window.detailRequests[1].resolve());
  await expect(page.getByText(/Noodles 2$/)).toBeVisible();
  await page.evaluate(() => window.detailRequests[0].resolve());
  await expect(page.getByText(/Noodles 1$/)).toHaveCount(0);
  await expect(page.getByText(/Noodles 2$/)).toBeVisible();
});

test('filter change hides previous rows during debounce', async ({ page }) => {
  await setup(page); await page.clock.install(); await page.clock.pauseAt(new Date());
  await page.getByLabel('Search orders').fill('missing');
  await expect(page.getByText('Loading orders…')).toBeVisible();
  await expect(page.locator('tbody tr')).toHaveCount(0);
  await page.clock.runFor(300);
  await expect(page.getByText('No orders found.', { exact: true })).toBeVisible();
});

test('list and thrown detail errors are announced and recoverable', async ({ page }) => {
  await setup(page); await page.evaluate(() => { window.listError = true; });
  await page.getByRole('button', { name: 'Refresh orders' }).click();
  await expect(page.getByRole('alert')).toContainText('Controlled list failure');
  await page.evaluate(() => { window.listError = false; window.detailError = true; });
  await page.getByRole('button', { name: 'Refresh orders' }).click();
  await expect(page.locator('tbody tr')).toHaveCount(25);
  await page.getByRole('cell', { name: 'QA-1', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Controlled detail failure');
});

test('manager cancellation validates, traps focus, blocks duplicate submits and refreshes on success', async ({ page }) => {
  await setup(page); await page.getByRole('cell', { name: 'QA-1', exact: true }).click();
  await page.getByRole('button', { name: 'Void Order', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('at least 3 characters');
  await page.getByLabel('Cancellation reason').fill('Duplicate order');
  await page.getByRole('button', { name: 'Void Order', exact: true }).click();
  const approval = page.getByRole('dialog', { name: 'Manager Approval Required' });
  await expect(approval).toBeVisible();
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    expect(await approval.evaluate(node => node.contains(document.activeElement))).toBe(true);
  }
  await expect(approval.getByRole('button', { name: 'Approve', exact: true })).toBeDisabled();
  await page.getByLabel('Manager', { exact: true }).fill('no match');
  await expect(approval).toContainText('No manager found.');
  await page.getByLabel('Manager', { exact: true }).fill('QA');
  await approval.getByRole('button', { name: 'QA Manager Manager', exact: true }).click();
  await page.getByLabel('Six-digit manager PIN').fill('123456');
  await page.evaluate(() => { window.voidError = true; });
  await approval.getByRole('button', { name: 'Approve', exact: true }).click();
  await expect(approval.getByRole('button', { name: 'Approving…' })).toBeDisabled();
  await page.keyboard.press('Escape'); await expect(approval).toBeVisible();
  await page.evaluate(() => window.resolveVoid());
  await expect(approval.getByRole('alert')).toContainText('Controlled approval failure');
  await page.evaluate(() => { window.voidError = false; });
  await approval.getByRole('button', { name: 'Approve', exact: true }).click();
  await page.evaluate(() => window.resolveVoid());
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.orderQueries.length)).toBe(2);
  expect(await page.evaluate(() => window.voidCalls)).toEqual(Array(2).fill({ id: '1', managerId: 'manager', reason: 'Duplicate order' }));
});

test('completed orders and read-only staff have no cancellation action', async ({ page }) => {
  await setup(page); await page.getByRole('cell', { name: 'QA-2', exact: true }).click();
  await expect(page.getByText(/Noodles 2$/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Void Order', exact: true })).toHaveCount(0);
  await setup(page, '?readOnly'); await page.getByRole('cell', { name: 'QA-1', exact: true }).click();
  await expect(page.getByText(/Noodles 1$/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Void Order', exact: true })).toHaveCount(0);
});

for (const width of [390, 1366]) test('list and pagination remain reachable at ' + width, async ({ page }, testInfo) => {
  await page.setViewportSize({ width, height: 844 }); await setup(page);
  const next = page.getByRole('button', { name: 'Next', exact: true }); await next.scrollIntoViewIfNeeded();
  const box = await next.boundingBox(); expect(box.x).toBeGreaterThanOrEqual(0); expect(box.x + box.width).toBeLessThanOrEqual(width);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await next.click(); await expect(page.locator('tbody')).toContainText('QA-26');
  expect(box.width).toBeGreaterThanOrEqual(44); expect(box.height).toBeGreaterThanOrEqual(44);
  const table = page.locator('table');
  await table.evaluate(node => { node.parentElement.scrollLeft = node.parentElement.scrollWidth; });
  await expect(page.getByRole('cell', { name: 'RM 11.48', exact: true })).toBeInViewport();
  await page.screenshot({ path: testInfo.outputPath('order-list.png') });
});

test('approval close/cancel and recent-manager shortcuts preserve the order without submitting', async ({ page }) => {
  await setup(page);
  await page.evaluate(() => localStorage.setItem('recentVoidManagers', JSON.stringify(['manager'])));
  await page.getByRole('button', { name: 'QA-1', exact: true }).focus();
  await page.keyboard.press('Enter');
  await page.getByLabel('Cancellation reason').fill('Duplicate order');
  await page.getByRole('button', { name: 'Void Order', exact: true }).click();
  const approval = page.getByRole('dialog', { name: 'Manager Approval Required' });
  await approval.getByRole('button', { name: 'QA Manager', exact: true }).click();
  await page.getByLabel('Six-digit manager PIN').fill('123456');
  await approval.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(approval).toHaveCount(0);
  await expect(page.getByLabel('Cancellation reason')).toHaveValue('Duplicate order');
  await page.getByRole('button', { name: 'Void Order', exact: true }).click();
  await expect(page.getByLabel('Six-digit manager PIN')).toHaveValue('');
  await approval.getByRole('button', { name: 'QA Manager', exact: true }).click();
  await approval.getByRole('button', { name: 'Selected QA Manager', exact: true }).click();
  await expect(page.getByLabel('Six-digit manager PIN')).toBeFocused();
  await page.getByRole('button', { name: '0 of 6 PIN digits entered' }).click();
  await expect(page.getByLabel('Six-digit manager PIN')).toBeFocused();
  await page.getByRole('button', { name: 'Close approval' }).click();
  expect(await page.evaluate(() => window.voidCalls.length)).toBe(0);
  await page.getByRole('button', { name: 'Close order details' }).click();
  await expect(page.getByRole('button', { name: 'QA-1', exact: true })).toBeFocused();
});

test('approver and thrown void failures recover without leaving busy controls', async ({ page }) => {
  await setup(page); await page.evaluate(() => { window.approverError = true; });
  await page.getByRole('button', { name: 'QA-1', exact: true }).click();
  await page.getByLabel('Cancellation reason').fill('Duplicate order');
  await page.getByRole('button', { name: 'Void Order', exact: true }).click();
  const approval = page.getByRole('dialog', { name: 'Manager Approval Required' });
  await expect(approval.getByRole('alert')).toContainText('Controlled approver failure');
  await page.getByRole('button', { name: 'Close approval' }).click();
  await page.evaluate(() => { window.approverError = false; window.throwVoid = true; });
  await page.getByRole('button', { name: 'Void Order', exact: true }).click();
  await approval.getByRole('button', { name: 'QA Manager Manager', exact: true }).click();
  await page.getByLabel('Six-digit manager PIN').fill('123456');
  await approval.getByRole('button', { name: 'Approve', exact: true }).click();
  await expect(approval.getByRole('alert')).toContainText('Controlled void failure');
  await expect(approval.getByRole('button', { name: 'Approve', exact: true })).toBeEnabled();
  await page.keyboard.press('Escape'); await expect(approval).toHaveCount(0);
  await expect(page.getByRole('dialog', { name: 'QA-1', exact: true })).toBeVisible();
});

test('empty page retains a way back after its last order disappears', async ({ page }) => {
  await setup(page); await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.locator('tbody')).toContainText('QA-26');
  await page.evaluate(() => { window.emptyList = true; });
  await page.getByRole('button', { name: 'Refresh orders' }).click();
  await expect(page.getByText('No orders found.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Previous', exact: true })).toBeEnabled();
  await page.evaluate(() => { window.emptyList = false; });
  await page.getByRole('button', { name: 'Previous', exact: true }).click();
  await expect(page.locator('tbody tr')).toHaveCount(25);
});

test('inverted date range shows a useful error and recovers without querying it', async ({ page }) => {
  await setup(page); await page.getByLabel('From date').fill('2026-12-03');
  await expect.poll(() => page.evaluate(() => window.orderQueries.at(-1).dateFrom)).toBe('2026-12-03');
  const count = await page.evaluate(() => window.orderQueries.length);
  await page.getByLabel('To date').fill('2026-12-02');
  await expect(page.getByRole('alert')).toContainText('From date must be on or before To date.');
  expect(await page.evaluate(() => window.orderQueries.length)).toBe(count);
  await page.getByLabel('From date').fill('2026-12-02');
  await expect(page.locator('tbody tr')).toHaveCount(25);
  await expect(page.getByRole('alert')).toHaveCount(0);
});

for (const kind of ['payments', 'audit']) test('shared operations hook preserves ' + kind + ' response shape during search', async ({ page }) => {
  await setup(page, '?probe=' + kind);
  const snapshot = page.getByLabel('Operations snapshot');
  await expect(snapshot).toContainText('"loading":false');
  await expect(snapshot).toContainText('"total":1');
  await expect(snapshot).toContainText(kind === 'payments' ? '"amount":11.48' : '"action":"QA"');
  await page.clock.install(); await page.clock.pauseAt(new Date());
  await page.getByLabel('Probe search').fill('filtered');
  await expect(snapshot).toContainText('"rows":[]');
  await expect(snapshot).toContainText('"loading":true');
  await page.clock.runFor(300);
  await expect(snapshot).toContainText('"id":"filtered"');
  await expect(snapshot).toContainText('"total":1');
  await expect(snapshot).toContainText('"loading":false');
});
