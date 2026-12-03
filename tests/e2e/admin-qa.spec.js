import { test, expect } from '@playwright/test';

async function mockDependencies(page) {
  await page.addInitScript(() => { window.dashboardRequests = []; window.reportQueries = []; });
  await page.route('**/src/repositories/admin.repository*', route => route.fulfill({ contentType: 'application/javascript', body: `
    export function fetchAdminDashboard(filters) { return new Promise(resolve => window.dashboardRequests.push({ filters, resolve })); }
    export function subscribeAdminDashboard(callback) { window.dashboardChange = callback; return () => {}; }
  ` }));
  await page.route('**/src/features/reports/repositories/reportRepository*', route => route.fulfill({ contentType: 'application/javascript', body: `
    export async function fetchReportActor() { return 'QA fixture'; }
    export async function fetchReportSummary() { return { data: { netSales: 9.90, taxAmount: 0.59, serviceCharge: 0.99, totalCollected: 11.48 } }; }
    export async function fetchReportPage(id, from, to, query) {
      window.reportQueries.push(query);
      if (window.reportReadError) return { error: { message: 'Controlled report read failure' } };
      let rows = Array.from({ length: 51 }, (_, index) => ({
        id: String(index), order_number: 'QA-' + (index + 1), report_date: from,
        subtotal: 9.90, discount: 0, tax: 0.59, service_charge: 0.99, order_total: 11.48, amount_paid: 11.48,
      }));
      if (query.search) rows = rows.filter(row => row.order_number.includes(query.search));
      if (query.sortKey === 'order_number') rows.sort((a, b) => (Number(a.id) - Number(b.id)) * (query.sortDirection === 'desc' ? -1 : 1));
      return { data: { total: rows.length, rows: rows.slice(query.offset, query.offset + query.limit) } };
    }
  ` }));
}
async function settle(page, index, amount) {
  await page.evaluate(({ index, amount }) => window.dashboardRequests[index].resolve({ data: { access: { reports: true }, sales: { netSales: amount } } }), { index, amount });
}

test('period changes hide prior totals, ignore late responses, and recover from errors', async ({ page }) => {
  await mockDependencies(page);
  await page.goto('/tests/e2e/admin-qa-harness.html');
  await expect.poll(() => page.evaluate(() => window.dashboardRequests.length)).toBe(1);
  await settle(page, 0, 11.48);
  const state = page.getByLabel('Dashboard state');
  await expect(state).toContainText('11.48');
  await page.getByRole('button', { name: 'Yesterday', exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.dashboardRequests.length)).toBe(2);
  await expect(state).not.toContainText('11.48');
  await expect(state).toContainText('"loading":true');
  await page.getByRole('button', { name: 'Last 7 days', exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.dashboardRequests.length)).toBe(3);
  await settle(page, 2, 30.48);
  await settle(page, 1, 99.99);
  await expect(state).toContainText('30.48');
  await expect(state).not.toContainText('99.99');
  await page.getByRole('button', { name: 'This month', exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.dashboardRequests.length)).toBe(4);
  await page.evaluate(() => window.dashboardRequests[3].resolve({ error: { message: 'Controlled request failure' } }));
  await expect(page.getByRole('alert')).toContainText('Controlled request failure');
  await expect(state).not.toContainText('30.48');
  await expect(state).toContainText('"loading":false');
  await page.getByRole('button', { name: /retry/i }).click();
  await expect.poll(() => page.evaluate(() => window.dashboardRequests.length)).toBe(5);
  await settle(page, 4, 44.48);
  await expect(state).toContainText('44.48');
  // A background refresh of the same query can retain its correctly labelled snapshot.
  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.dashboardRequests.length)).toBe(6);
  await page.evaluate(() => window.dashboardRequests[5].resolve({ error: { message: 'Controlled refresh failure' } }));
  await expect(page.getByRole('alert')).toContainText('Controlled refresh failure');
  await expect(state).toContainText('44.48');
});

for (const width of [390, 1366]) {
  test(`Daily Sales pagination is named, reachable and fetches adjacent pages at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await mockDependencies(page);
    await page.goto('/tests/e2e/admin-qa-harness.html?reports');
    await page.getByRole('button', { name: 'Generate Preview', exact: true }).click();
    const nav = page.getByRole('navigation', { name: 'Report pagination' });
    await expect(nav).toBeVisible();
    const previous = nav.getByRole('button', { name: 'Previous report page' });
    const next = nav.getByRole('button', { name: 'Next report page' });
    await expect(previous).toBeDisabled();
    await next.scrollIntoViewIfNeeded();
    const box = await next.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    await next.focus();
    await page.keyboard.press('Enter');
    await expect(nav).toContainText('Page 2 of 2');
    await expect(page.getByRole('cell', { name: 'QA-51', exact: true })).toBeVisible();
    await expect(next).toBeDisabled();
    await previous.click();
    await expect(nav).toContainText('Page 1 of 2');
    await expect.poll(() => page.evaluate(() => window.reportQueries.map(query => query.offset))).toEqual([0, 50, 0]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}


test('Daily Sales sorting, row counts, search, empty results and error recovery stay connected', async ({ page }) => {
  await mockDependencies(page);
  await page.goto('/tests/e2e/admin-qa-harness.html?reports');
  await page.getByRole('button', { name: 'Generate Preview', exact: true }).click();
  const nav = page.getByRole('navigation', { name: 'Report pagination' });
  await expect(nav).toContainText('Page 1 of 2');
  await nav.getByRole('button', { name: 'Next report page' }).click();
  await expect(nav).toContainText('Page 2 of 2');
  await page.getByRole('button', { name: 'Order No', exact: true }).click();
  await expect(nav).toContainText('Page 1 of 2');
  await expect(page.locator('tbody tr').first()).toContainText('QA-1');
  await page.getByRole('button', { name: 'Order No', exact: true }).click();
  await expect(page.locator('tbody tr').first()).toContainText('QA-51');
  await expect.poll(() => page.evaluate(() => window.reportQueries.at(-1).sortDirection)).toBe('desc');
  await page.getByRole('combobox', { name: 'Rows', exact: true }).selectOption('25');
  await expect(nav).toContainText('Page 1 of 3');
  const search = page.getByPlaceholder('Search this generated report');
  await search.fill('QA-51');
  await expect(nav).toContainText('Showing 1–1 of 1');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await search.fill('no-matching-fixture');
  await expect(page.getByText('No transactions found for the selected period.')).toBeVisible();
  await expect(nav.getByRole('button', { name: 'Next report page' })).toBeDisabled();
  await page.evaluate(() => { window.reportReadError = true; });
  await page.getByRole('button', { name: 'Regenerate report' }).click();
  await expect(page.getByRole('alert')).toContainText('Controlled report read failure');
  await page.evaluate(() => { window.reportReadError = false; });
  await page.getByRole('button', { name: 'Generate Preview', exact: true }).click();
  await expect(nav).toContainText('Page 1 of 3');
  await expect(page.getByRole('alert')).toHaveCount(0);
});
