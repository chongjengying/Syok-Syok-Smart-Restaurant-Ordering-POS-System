import { test, expect } from '@playwright/test';
async function setup(page, query = '') {
  await page.addInitScript(() => { window.paymentCalls = []; window.refundCalls = []; window.orderRequests = []; });
  await page.route('**/src/hooks/usePaymentProviders*', route => route.fulfill({ contentType: 'application/javascript', body: `export const usePaymentProviders = () => ({ providers: [{ providerId: 'TEST', displayName: 'Sandbox provider' }], error: '', refresh() {} });` }));
  await page.route('**/src/services/payment.service*', route => route.fulfill({ contentType: 'application/javascript', body: `
    export function refundOrder(...args) {
      window.refundCalls.push(args);
      if (window.refundError) return Promise.reject(Error('Refund network failure'));
      if (window.deferRefund) return new Promise(resolve => window.releaseRefund = () => resolve({ data: { remainingRefundable: 0 } }));
      return Promise.resolve({ data: { remainingRefundable: 0 } });
    }
  ` }));
  await page.route('**/src/repositories/payment.repository*', route => route.fulfill({ contentType: 'application/javascript', body: `
    export async function fetchOrderRefunds() { return { data: window.priorRefunds || [] }; }
  ` }));
  await page.route('**/src/repositories/order.repository*', route => route.fulfill({ contentType: 'application/javascript', body: `
    const detail = id => ({ id, status: 'COMPLETED', payment_status: 'PAID', total: '11.48',
      order_items: [{ id: 'item-' + id, product_name_snapshot: 'Noodles ' + id, quantity: 2, line_total: '11.48', item_status: 'ACTIVE' }],
      payments: [{ id: id.replace('o', 'p'), payment_number: id.replace('o', 'PAY-'), status: 'PAID', payment_method: window.nonCash ? 'CARD' : 'CASH', amount: '11.48', received_amount: '20.00', change_amount: '8.52', optional_reference_no: 'REF-' + id, split_type: 'FULL' }] });
    export function fetchOrder(id) {
      if (window.orderError) return Promise.reject(Error('Original sale unavailable'));
      if (window.deferOrder) return new Promise(resolve => window.orderRequests.push({ id, resolve: () => resolve({ data: detail(id) }) }));
      return Promise.resolve({ data: detail(id) });
    }
  ` }));
  await page.route('**/src/repositories/admin.repository*', route => route.fulfill({ contentType: 'application/javascript', body: `
    const rows = Array.from({ length: 26 }, (_, i) => ({ id: 'p' + i, order_id: 'o' + i, payment_number: 'PAY-' + i, order_number: 'ORDER-' + i,
      optional_reference_no: 'REF-o' + i, amount: ['9.90','0.59','0.99','11.48'][i % 4], payment_method: i % 2 && i !== 3 ? 'CARD' : 'CASH', status: i === 1 ? 'VOIDED' : i === 2 ? 'REFUNDED' : 'PAID',
      provider_id: i % 2 ? 'TEST' : null, staff_name: 'QA Cashier', created_at: new Date(Date.UTC(2026,11,2,12,0,26-i)).toISOString() }));
    export async function fetchAdminPayments(filters) {
      window.paymentCalls.push(filters);
      if (window.listError) throw Error('Payment list unavailable');
      let found = rows.filter(row => (!filters.search || row.optional_reference_no === filters.search || row.payment_number === filters.search) && (!filters.method || filters.method === row.payment_method) && (!filters.status || filters.status === row.status) && (!filters.provider || filters.provider === row.provider_id));
      if (window.shrink) found = found.slice(0,1);
      return { data: { rows: found.slice((filters.page-1)*25, filters.page*25), total: found.length } };
    }
    export async function fetchAdminRefunds(filters) {
      if (window.historyError) throw Error('Refund history unavailable');
      return { data: filters.search ? [] : [{ id: 'r1', refund_number: 'REFUND-1', order_number: 'ORDER-0', payment_number: 'PAY-0', amount: '1.25', tax_amount: '0.07', refund_type: 'PARTIAL', status: 'COMPLETED', refunded_at: '2026-12-02T00:00:00Z', reason: 'QA reason', total_count: 1 }] };
    }
    export async function fetchAdminOrders() { return { data: {} }; }
    export async function fetchAuditLogs() { return { data: [] }; }
    export async function fetchAdminReport() { return { data: [] }; }
  ` }));
  await page.goto('/tests/e2e/admin-payments-harness.html' + query + '#admin/payments');
  await expect(page.locator('tbody tr')).toHaveCount(25);
}
const refundDialog = page => page.getByRole('dialog', { name: 'Refund PAY-3', exact: true });
async function openRefund(page) { await page.locator('tbody tr').nth(3).getByRole('button', { name: 'Refund', exact: true }).click(); await expect(refundDialog(page).getByText('Noodles o3', { exact: true })).toBeVisible(); }
async function fillRefund(page) { const d = refundDialog(page); await d.getByPlaceholder('Required refund reason').fill('Customer requested refund'); await d.getByRole('textbox', { name: 'Type PAY-3 to confirm' }).fill('PAY-3'); }

test('history amounts, reference search, filters and pagination', async ({ page }) => {
  await setup(page);
  for (const [index, amount] of ['9.90', '0.59', '0.99', '11.48'].entries()) await expect(page.locator('tbody tr').nth(index)).toContainText('RM ' + amount);
  await page.getByRole('button', { name: 'Next', exact: true }).click(); await expect(page.locator('tbody tr')).toHaveCount(1);
  await page.getByRole('textbox', { name: 'Search payments' }).fill('REF-o5'); await expect(page.locator('tbody tr')).toHaveCount(1); await expect(page.locator('tbody')).toContainText('PAY-5');
  await page.getByRole('combobox', { name: 'Payment method', exact: true }).selectOption('CARD');
  await page.getByRole('combobox', { name: 'Status', exact: true }).selectOption('PAID');
  await page.getByRole('combobox', { name: 'Payment provider', exact: true }).selectOption('TEST');
  await expect.poll(() => page.evaluate(() => window.paymentCalls.at(-1))).toMatchObject({ method: 'CARD', status: 'PAID', provider: 'TEST', page: 1 });
});

test('VOIDED status can be filtered and empty state is explicit', async ({ page }) => {
  await setup(page);
  await page.getByRole('combobox', { name: 'Status', exact: true }).selectOption('VOIDED');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await page.getByRole('textbox', { name: 'Search payments' }).fill('missing');
  await expect(page.getByText('No payments found.', { exact: true })).toBeVisible();
});

test('payment details show reference, tender/change and correct selected payment', async ({ page }) => {
  await setup(page);
  await page.getByRole('button', { name: 'PAY-3', exact: true }).click();
  const d = page.getByRole('dialog', { name: 'Payment PAY-3', exact: true });
  await expect(d).toContainText('REF-o3'); await expect(d).toContainText('RM 11.48'); await expect(d).toContainText('RM 20.00'); await expect(d).toContainText('RM 8.52');
});

test('invalid refund amounts never reach submission', async ({ page }) => {
  await setup(page); await openRefund(page); await fillRefund(page);
  for (const amount of ['0', '-1', '1e2', '0x10', '1.001', '1..2', '12']) {
    await refundDialog(page).getByRole('textbox', { name: 'Refund amount', exact: true }).fill(amount);
    await refundDialog(page).getByRole('button', { name: 'Confirm Refund', exact: true }).click();
    await expect(refundDialog(page).getByRole('alert')).toBeVisible();
    expect(await page.evaluate(() => window.refundCalls.length)).toBe(0);
  }
});

test('refund confirmation and busy dialog resist duplicate submission/dismissal', async ({ page }) => {
  await setup(page); await openRefund(page);
  await expect(refundDialog(page).getByRole('button', { name: 'Confirm Refund' })).toBeDisabled();
  await fillRefund(page); await page.evaluate(() => window.deferRefund = true);
  await refundDialog(page).getByRole('button', { name: 'Confirm Refund' }).dblclick();
  await expect.poll(() => page.evaluate(() => window.refundCalls.length)).toBe(1);
  await page.keyboard.press('Escape'); await expect(refundDialog(page)).toBeVisible();
  await expect(refundDialog(page).getByRole('button', { name: 'Close', exact: true })).toBeDisabled();
  await expect(refundDialog(page).getByPlaceholder('Required refund reason')).toBeDisabled();
  await page.evaluate(() => window.releaseRefund()); await expect(refundDialog(page)).not.toBeVisible();
});

test('late original sale response cannot overwrite the next refund', async ({ page }) => {
  await setup(page); await page.evaluate(() => window.deferOrder = true);
  await page.locator('tbody tr').nth(3).getByRole('button', { name: 'Refund', exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.orderRequests.length)).toBe(1);
  await page.keyboard.press('Escape'); await page.evaluate(() => window.deferOrder = false);
  await page.locator('tbody tr').nth(4).getByRole('button', { name: 'Refund', exact: true }).click();
  const d = page.getByRole('dialog', { name: 'Refund PAY-4', exact: true });
  await expect(d.getByText('Noodles o4', { exact: true })).toBeVisible();
  await page.evaluate(() => window.orderRequests[0].resolve());
  await expect(d.getByText('Noodles o3', { exact: true })).toHaveCount(0);
});

test('partial refunds reduce remaining balance and item quantities', async ({ page }) => {
  await setup(page);
  await page.evaluate(() => window.priorRefunds = [{ amount: '5.74', refund_items: [{ order_item_id: 'item-o3', quantity: 1 }] }]);
  await openRefund(page);
  await expect(refundDialog(page).getByRole('textbox', { name: 'Refund amount', exact: true })).toHaveValue('5.74');
  await expect(refundDialog(page).getByRole('spinbutton', { name: 'Refund quantity for Noodles o3' })).toHaveAttribute('max', '1');
});

test('refund history immediately clears stale rows and recovers after network failure', async ({ page }) => {
  await setup(page); await page.getByRole('button', { name: 'Refund History', exact: true }).click();
  await expect(page.locator('tbody')).toContainText('REFUND-1');
  await page.getByRole('textbox', { name: 'Search refund history' }).fill('missing');
  await expect(page.locator('tbody tr')).toHaveCount(0);
  await page.evaluate(() => window.historyError = true);
  await page.getByRole('textbox', { name: 'Search refund history' }).fill('offline');
  await expect(page.getByRole('alert')).toContainText('Refund history unavailable');
});

test('payment query date validation and last-page recovery', async ({ page }) => {
  await setup(page);
  await page.getByRole('button', { name: 'Next', exact: true }).click(); await expect(page.locator('tbody tr')).toHaveCount(1);
  await page.evaluate(() => window.shrink = true); await page.getByRole('button', { name: 'Refresh payments' }).click();
  await expect(page.locator('tbody')).toContainText('PAY-0'); await expect(page.getByText('Page 1', { exact: true })).toBeVisible();
  await page.getByLabel('From date').fill('2026-12-03'); await page.getByLabel('To date').fill('2026-12-02');
  await expect(page.getByRole('alert')).toContainText('From date');
});

test('selected item preview matches original amount and remaining quantity bounds', async ({ page }) => {
  await setup(page); await openRefund(page); await fillRefund(page);
  const d = refundDialog(page), quantity = d.getByRole('spinbutton', { name: 'Refund quantity for Noodles o3' });
  await quantity.fill('1');
  await expect(d.getByRole('textbox', { name: 'Refund amount', exact: true })).toHaveValue('5.74');
  await quantity.fill('1.5'); await d.getByRole('button', { name: 'Confirm Refund' }).click(); await expect(d.getByRole('alert')).toContainText('whole item quantity');
  await quantity.fill('3'); await d.getByRole('button', { name: 'Confirm Refund' }).click(); await expect(d.getByRole('alert')).toContainText('remaining refundable quantity');
  await quantity.fill('1'); await d.getByRole('button', { name: 'Confirm Refund' }).click();
  await expect(d).not.toBeVisible();
  expect(await page.evaluate(() => window.refundCalls[0].slice(3))).toEqual([null, [{ orderItemId: 'item-o3', quantity: 1 }]]);
});

test('refund retry preserves key/payload and original-sale errors prevent submission', async ({ page }) => {
  await setup(page); await page.evaluate(() => window.orderError = true);
  await page.locator('tbody tr').nth(3).getByRole('button', { name: 'Refund', exact: true }).click();
  await expect(refundDialog(page).getByRole('alert')).toContainText('Original sale unavailable');
  await expect(refundDialog(page).getByRole('button', { name: 'Confirm Refund' })).toBeDisabled();
  await page.keyboard.press('Escape'); await page.evaluate(() => { window.orderError = false; window.refundError = true; });
  await openRefund(page); await fillRefund(page);
  await refundDialog(page).getByRole('button', { name: 'Confirm Refund' }).click();
  await expect(refundDialog(page).getByRole('alert')).toContainText('Refund network failure');
  await expect(refundDialog(page).getByRole('textbox', { name: 'Refund amount', exact: true })).toBeDisabled();
  await page.evaluate(() => window.refundError = false);
  await refundDialog(page).getByRole('button', { name: 'Confirm Refund' }).click();
  await expect(refundDialog(page)).not.toBeVisible();
  const calls = await page.evaluate(() => window.refundCalls); expect(calls).toHaveLength(2); expect(calls[0]).toEqual(calls[1]);
});

test('unsupported non-cash reversals remain blocked and read-only users have no refund controls', async ({ page }) => {
  await setup(page); await page.evaluate(() => window.nonCash = true);
  await page.locator('tbody tr').nth(3).getByRole('button', { name: 'Refund', exact: true }).click();
  await expect(refundDialog(page).getByRole('alert')).toContainText('verified provider reversal');
  await expect(refundDialog(page).getByRole('button', { name: 'Confirm Refund' })).toBeDisabled();
  expect(await page.evaluate(() => window.refundCalls.length)).toBe(0);
  await page.keyboard.press('Escape');
  await page.goto('/tests/e2e/admin-payments-harness.html?readOnly#admin/payments');
  await expect(page.locator('tbody tr')).toHaveCount(25);
  await expect(page.getByRole('button', { name: 'Refund', exact: true })).toHaveCount(0);
});

test('payment filters clear stale rows immediately and list errors remain recoverable', async ({ page }) => {
  await setup(page);
  await page.getByRole('textbox', { name: 'Search payments' }).fill('missing');
  await expect(page.getByRole('button', { name: 'PAY-0', exact: true })).toHaveCount(0);
  await expect(page.getByText('No payments found.', { exact: true })).toBeVisible();
  await page.evaluate(() => window.listError = true);
  await page.getByRole('button', { name: 'Refresh payments' }).click();
  await expect(page.getByRole('alert')).toContainText('Payment list unavailable');
  await expect(page.getByText('No payments found.', { exact: true })).toHaveCount(0);
  await page.evaluate(() => window.listError = false);
  await page.getByRole('textbox', { name: 'Search payments' }).fill('');
  await expect(page.locator('tbody tr')).toHaveCount(25);
});

test('late payment detail and detail error cannot contaminate another selected payment', async ({ page }) => {
  await setup(page); await page.evaluate(() => window.deferOrder = true);
  await page.getByRole('button', { name: 'PAY-3', exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.orderRequests.length)).toBe(1);
  await page.keyboard.press('Escape');
  await page.evaluate(() => { window.deferOrder = false; window.orderError = true; });
  await page.getByRole('button', { name: 'PAY-4', exact: true }).click();
  const d = page.getByRole('dialog', { name: 'Payment PAY-4', exact: true });
  await expect(d.getByRole('alert')).toContainText('Original sale unavailable');
  await page.evaluate(() => window.orderRequests[0].resolve());
  await expect(d).toContainText('REF-o4');
  await expect(d.getByText('REF-o3', { exact: true })).toHaveCount(0);
  await page.evaluate(() => window.orderError = false);
  await d.getByRole('button', { name: 'Retry payment details' }).click();
  await expect(d.getByRole('alert')).toHaveCount(0);
  await expect(d).toContainText('RM 20.00');
});
