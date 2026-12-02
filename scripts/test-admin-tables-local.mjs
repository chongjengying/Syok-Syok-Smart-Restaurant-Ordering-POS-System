import assert from 'node:assert/strict';
import { chromium, expect } from '@playwright/test';
import { createPosAuditFixture, getLocalPosAppOrigin } from './pos-audit-fixture-local.mjs';

const origin = await getLocalPosAppOrigin();
const fixture = await createPosAuditFixture();
const tableNumber = `QA-${fixture.suffix}`;
let browser;

try {
  await fixture.service(`/rest/v1/profiles?id=eq.${fixture.adminAuthId}`, 'PATCH', {
    branch_id: null,
    default_branch_id: null,
  });
  const tableInput = { tableNumber, area: 'Patio', capacity: 4 };
  const missingBranch = await fixture.admin('/functions/v1/tables', 'POST', tableInput, 409);
  assert.equal(missingBranch.code, 'BRANCH_REQUIRED');
  const invalidBranch = await fixture.admin('/functions/v1/tables', 'POST', { ...tableInput, branchId: 'invalid' }, 400);
  assert.equal(invalidBranch.code, 'INVALID_BRANCH');

  browser = await chromium.launch();
  const page = await browser.newPage();
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('dialog', (dialog) => void dialog.accept());
  await page.goto(`${origin}/admin`);
  await page.locator('#current-email').fill(fixture.email);
  await page.locator('#current-password').fill(fixture.password);
  await page.getByRole('button', { name: /sign in/i }).last().click();
  await page.locator('.admin-shell').waitFor();
  await page.goto(`${origin}/admin#admin/tables`);
  assert.equal(new URL(page.url()).hash, '#admin/tables');

  const branchPicker = page.getByRole('combobox', { name: 'Table branch' });
  const addTable = page.getByRole('button', { name: 'Add Table', exact: true });
  const tableName = page.getByRole('textbox', { name: 'Name', exact: true });
  const area = page.getByRole('textbox', { name: 'Area', exact: true });
  const capacity = page.getByRole('spinbutton', { name: 'Capacity', exact: true });
  const tableNumberInput = page.getByRole('textbox', { name: 'Table number', exact: true });
  await expect(addTable).toBeDisabled();
  await branchPicker.selectOption(fixture.branch.id);
  await addTable.click();
  await tableNumberInput.fill(tableNumber);
  await tableName.fill('Window');
  await area.fill(tableInput.area);
  await capacity.fill(String(tableInput.capacity));
  await page.getByRole('button', { name: 'Save Table', exact: true }).click();
  await expect(page.getByText('Table created successfully.', { exact: true })).toBeVisible();

  const saved = await fixture.service(`/rest/v1/restaurant_tables?branch_id=eq.${fixture.branch.id}&table_number=eq.${tableNumber}&select=table_name,area,capacity`);
  assert.deepEqual(saved, [{ table_name: 'Window', area: 'Patio', capacity: 4 }]);

  await page.reload();
  await branchPicker.selectOption(fixture.branch.id);
  const tableCard = page.getByRole('article').filter({
    has: page.getByText(`Table ${tableNumber}`, { exact: true }),
  });
  await expect(tableCard).toBeVisible();
  await tableCard.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(tableNumberInput).toHaveValue(tableNumber);
  await expect(tableName).toHaveValue('Window');
  await expect(area).toHaveValue(tableInput.area);
  await expect(capacity).toHaveValue(String(tableInput.capacity));
  assert.deepEqual(pageErrors, []);
  console.log('VERIFIED PASS: branchless admin validation, real table creation, and edit-field persistence after reload');
} catch (error) {
  console.error('VERIFIED FAIL:', fixture.sanitize(error.message));
  process.exitCode = 1;
} finally {
  await browser?.close();
  await fixture.cleanup();
}
