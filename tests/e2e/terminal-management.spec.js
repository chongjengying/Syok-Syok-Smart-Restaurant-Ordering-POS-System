import { expect, test } from '@playwright/test';

const terminal = {
  id: 'kitchen-terminal',
  name: 'Kitchen display',
  terminal_code: 'KITCHEN-01',
  company_id: 'company-a',
  branch_id: 'branch-a',
  terminal_type: 'KITCHEN',
  registration_status: 'REGISTERED',
  status: 'ACTIVE',
  lock_status: 'UNLOCKED',
};

const mainBranch = { id: 'branch-a', company_id: 'company-a', code: 'MAIN', name: 'Main branch', status: 'ACTIVE' };
const secondBranch = { id: 'branch-b', company_id: 'company-a', code: 'PARK', name: 'Park branch', status: 'ACTIVE' };

async function mockTerminal(page, { beforeRevoke, beforeMove, beforeReplace, branches = [mainBranch] } = {}) {
  const revocations = [];
  const replacements = [];
  const moves = [];
  const saves = [];
  let current = terminal;
  await page.routeWebSocket(/\/realtime\/v1\/websocket/, socket => socket.close());
  await page.route('**/rest/v1/**', async route => {
    const { pathname, searchParams } = new URL(route.request().url());
    const revoked = current.registration_status === 'REVOKED';
    switch (pathname) {
      case '/rest/v1/pos_terminals':
        return route.fulfill({ json: [current].filter(row => !searchParams.has('branch_id') || searchParams.get('branch_id') === `eq.${row.branch_id}`) });
      case '/rest/v1/branches':
        return route.fulfill({ json: branches });
      case '/rest/v1/terminal_staff_sessions':
        return route.fulfill({ json: revoked ? [] : [{ status: 'ACTIVE', profiles: { name: 'Kitchen staff' } }] });
      case '/rest/v1/audit_logs':
        return route.fulfill({ json: revoked ? [{ id: 'audit-1', action: 'TERMINAL_DEVICE_REVOKED' }] : [] });
      case '/rest/v1/rpc/get_terminal_access_configuration':
        return route.fulfill({ json: { accessMode: 'ALL_BRANCH_STAFF', staff: [] } });
      case '/rest/v1/rpc/get_terminal_device_assignment_history':
        return route.fulfill({ json: [{ assignment_id: 'assignment-1', device_name: 'Kitchen tablet', status: revoked ? 'REVOKED' : 'ACTIVE' }] });
      case '/rest/v1/rpc/manage_terminal_device': {
        replacements.push(route.request().postDataJSON());
        const error = await beforeReplace?.(replacements.length);
        if (error) return route.fulfill({ status: 400, json: { message: error } });
        current = { ...current, registration_status: 'UNREGISTERED' };
        const code = String(100000 + crypto.getRandomValues(new Uint32Array(1))[0] % 900000);
        return route.fulfill({ json: { terminalId: current.id, terminalCode: current.terminal_code, code, expiresAt: new Date(Date.now() + 300_000).toISOString() } });
      }
      case '/rest/v1/rpc/reassign_pos_terminal': {
        const move = route.request().postDataJSON();
        moves.push(move);
        const error = await beforeMove?.(moves.length);
        if (error) return route.fulfill({ status: 400, json: { message: error } });
        current = { ...current, branch_id: move.p_branch_id, registration_status: 'UNREGISTERED', status: 'INACTIVE' };
        return route.fulfill({ json: current });
      }
      case '/rest/v1/rpc/save_terminal_with_access': {
        const save = route.request().postDataJSON();
        saves.push(save);
        current = { ...current, name: save.p_name };
        return route.fulfill({ json: current });
      }
      case '/rest/v1/rpc/transition_pos_terminal': {
        revocations.push(route.request().postDataJSON());
        const error = await beforeRevoke?.(revocations.length);
        if (error) return route.fulfill({ status: 403, json: { message: error } });
        current = { ...terminal, registration_status: 'REVOKED', status: 'INACTIVE', lock_status: 'LOCKED' };
        return route.fulfill({ json: current });
      }
      default:
        return route.abort('blockedbyclient');
    }
  });
  return { revocations, replacements, moves, saves };
}

test('revoke from the terminal list confirms the selected device and updates the row', async ({ page }) => {
  let finishRevoke;
  const pendingRevoke = new Promise(resolve => { finishRevoke = resolve; });
  const { revocations } = await mockTerminal(page, { beforeRevoke: () => pendingRevoke });
  await page.goto('/tests/e2e/terminal-management-harness.html');

  const menu = page.getByRole('button', { name: 'More actions for Kitchen display' });
  const revoke = page.getByRole('button', { name: 'Revoke device', exact: true });
  const confirmation = page.getByRole('dialog', { name: 'Revoke device access?' });

  await menu.click();
  await revoke.click({ timeout: 3_000 });
  await expect(confirmation).toContainText('KITCHEN-01');
  await expect(confirmation).toContainText('Main branch');
  await confirmation.getByRole('button', { name: 'Cancel' }).click();
  expect(revocations).toHaveLength(0);

  await menu.press('Enter');
  await revoke.press('Enter');
  await confirmation.getByRole('button', { name: 'Revoke device' }).click();
  await expect(confirmation.getByRole('button', { name: 'Processing…' })).toBeDisabled();
  await expect.poll(() => revocations).toEqual([
    { p_terminal_id: terminal.id, p_action: 'REVOKE', p_device_identifier: null },
  ]);
  finishRevoke();
  await expect(confirmation).toBeHidden();
  await expect(page.getByRole('button', { name: 'View details for Kitchen display' }).getByText('Revoked', { exact: true })).toBeVisible();
});

test('revoke from terminal details shows a denial and refreshes device history after success', async ({ page }) => {
  await mockTerminal(page, { beforeRevoke: attempt => attempt === 1 ? 'INSUFFICIENT_PERMISSION' : null });
  await page.goto('/tests/e2e/terminal-management-harness.html');

  await page.getByRole('button', { name: 'View', exact: true }).click();
  await expect(page.getByRole('strong').filter({ hasText: /^Kitchen staff$/ })).toBeVisible();
  await expect(page.getByText(/^CURRENT DEVICE$/)).toBeVisible();
  await page.getByRole('button', { name: 'More actions', exact: true }).click();
  await page.getByRole('button', { name: 'Revoke device', exact: true }).click();

  const confirmation = page.getByRole('dialog', { name: 'Revoke device access?' });
  await confirmation.getByRole('button', { name: 'Revoke device' }).click();
  await expect(confirmation.getByRole('alert')).toContainText('You do not have permission');
  await confirmation.getByRole('button', { name: 'Revoke device' }).click();
  await expect(confirmation).toBeHidden();
  await expect(page.getByText('Unbound', { exact: true })).toBeVisible();
  await expect(page.getByRole('strong').filter({ hasText: /^No staff signed in$/ })).toBeVisible();
  await expect(page.getByText(/^CURRENT DEVICE$/)).toHaveCount(0);
  await expect(page.getByText('Kitchen tablet', { exact: true })).toBeVisible();
  await expect(page.getByText('Terminal Device Revoked', { exact: true })).toBeVisible();
});

test('admin replacement reports an open shift and shows an activation code after reconciliation', async ({ page }) => {
  const { replacements } = await mockTerminal(page, { beforeReplace: attempt => attempt === 1 ? 'ACTIVE_SHIFT_DEVICE_CHANGE_BLOCKED' : null });
  await page.goto('/tests/e2e/terminal-management-harness.html');

  await page.getByRole('button', { name: 'More actions for Kitchen display' }).click();
  await page.getByRole('button', { name: 'Replace device' }).click();
  const confirmation = page.getByRole('dialog', { name: 'Replace device?' });
  expect(replacements).toHaveLength(0);
  await confirmation.getByRole('button', { name: 'Replace device' }).click();
  await expect(confirmation.getByRole('alert')).toContainText('Close or reconcile the open shift');
  await confirmation.getByRole('button', { name: 'Replace device' }).click();
  await expect(confirmation).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Activation Code Generated' })).toBeVisible();
  expect(replacements).toEqual(Array.from({ length: 2 }, () => ({ p_terminal_id: terminal.id, p_action: 'REPLACE', p_reason: null })));
});

test('edit terminal checks the destination branch, confirms the move, and saves later edits there', async ({ page }) => {
  const { moves, saves } = await mockTerminal(page, {
    branches: [mainBranch, secondBranch,
      { ...secondBranch, id: 'branch-inactive', status: 'INACTIVE', code: 'OLD', name: 'Inactive branch' },
      { ...secondBranch, id: 'branch-foreign', company_id: 'company-b', code: 'ELSE', name: 'Another company' },
    ],
    beforeMove: attempt => attempt === 1 ? 'TERMINAL_HAS_OPEN_SHIFT' : null,
  });
  await page.goto('/tests/e2e/terminal-management-harness.html');

  await page.getByRole('button', { name: 'View', exact: true }).click();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  const branch = page.getByRole('combobox', { name: 'Branch', exact: true });
  await expect(branch).toBeEnabled();
  await expect(branch.getByRole('option')).toHaveText(['MAIN · Main branch', 'PARK · Park branch']);
  await page.getByRole('textbox', { name: 'Terminal name' }).fill('Kitchen display 2');
  await branch.selectOption(secondBranch.id);
  await page.getByRole('button', { name: 'Review branch move' }).click();

  const confirmation = page.getByRole('dialog', { name: 'Move terminal to another branch?' });
  await expect(confirmation).toContainText('Main branch');
  await expect(confirmation).toContainText('Park branch');
  await expect(confirmation).toContainText('fresh activation code');
  expect(moves).toHaveLength(0);
  await confirmation.getByRole('button', { name: 'Move terminal' }).click();
  await expect(confirmation.getByRole('alert')).toContainText('Close and reconcile the open shift');
  await confirmation.getByRole('button', { name: 'Move terminal' }).click();
  await expect(confirmation).toBeHidden();
  expect(moves).toEqual(Array.from({ length: 2 }, () => ({ p_terminal_id: terminal.id, p_branch_id: secondBranch.id })));
  expect(saves).toHaveLength(0);
  await expect(branch).toHaveValue(secondBranch.id);
  await expect(page.getByRole('textbox', { name: 'Terminal name' })).toHaveValue('Kitchen display 2');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect.poll(() => saves).toMatchObject([{ p_id: terminal.id, p_branch_id: secondBranch.id, p_name: 'Kitchen display 2' }]);
  await expect(page.getByRole('button', { name: 'Activate', exact: true })).toBeVisible();
});

test('edit terminal explains when there is no other eligible branch', async ({ page }) => {
  await mockTerminal(page);
  await page.goto('/tests/e2e/terminal-management-harness.html');

  await page.getByRole('button', { name: 'More actions for Kitchen display' }).click();
  await page.getByRole('button', { name: 'Edit terminal' }).click();
  const branch = page.getByRole('combobox', { name: 'Branch', exact: true });
  await expect(branch).toHaveValue(mainBranch.id);
  await expect(branch).toBeDisabled();
  await expect(branch).toHaveAccessibleDescription(/No other active branch is available/);
  await expect(page.getByRole('button', { name: 'Save changes' })).toBeEnabled();
});

test('the branch terminal list confirms moves and removes the terminal after it leaves', async ({ page }) => {
  const { moves } = await mockTerminal(page, { branches: [mainBranch, secondBranch] });
  await page.goto(`/tests/e2e/terminal-management-harness.html?branchId=${mainBranch.id}`);

  const menu = page.getByRole('button', { name: 'More actions for Kitchen display' });
  const confirmation = page.getByRole('dialog', { name: 'Move terminal to another branch?' });
  await menu.click();
  await page.getByRole('combobox', { name: 'Move Kitchen display' }).selectOption(secondBranch.id);
  await confirmation.getByRole('button', { name: 'Cancel' }).click();
  expect(moves).toHaveLength(0);

  await menu.click();
  await page.getByRole('button', { name: 'Edit terminal' }).click();
  await page.getByRole('combobox', { name: 'Branch', exact: true }).selectOption(secondBranch.id);
  await page.getByRole('button', { name: 'Review branch move' }).click();
  await confirmation.getByRole('button', { name: 'Move terminal' }).click();
  await expect(confirmation).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Edit terminal' })).toBeHidden();
  await expect(page.getByText('No terminals match the filters.')).toBeVisible();
  expect(moves).toEqual([{ p_terminal_id: terminal.id, p_branch_id: secondBranch.id }]);
});
