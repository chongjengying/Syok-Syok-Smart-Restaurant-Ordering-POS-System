import { test, expect } from '@playwright/test';

test('setup cards reflect saved progress and refresh without claiming activation', async ({ page }) => {
  let state = { branch_name: 'First branch', menu: false, checkout: false, staff: false };
  let fail = false;
  await page.route('**/rest/v1/branches?*', route => route.fulfill({ status:200, contentType:'application/json', body:JSON.stringify([{id:'first',code:'FIRST',name:'First branch',status:'ACTIVE'}]) }));
  await page.route('**/rest/v1/rpc/get_branch_setup_progress', route => route.fulfill({
    status: fail ? 500 : 200, contentType: 'application/json', body: JSON.stringify(fail ? { message: 'Offline' } : state),
  }));
  await page.goto('/tests/e2e/setup-progress-harness.html');
  const cards = page.getByRole('region', { name: 'Continue restaurant setup' });
  await expect(cards.getByText('Progress for First branch.')).toBeVisible();
  await expect(cards.getByText('Incomplete', { exact: true })).toHaveCount(3);
  await expect(cards.getByText('No terminals registered for this branch.')).toBeVisible();
  await cards.getByRole('button', { name: 'Menu items' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-route', 'products');
  state = { ...state, menu: true, checkout: true, staff: true };
  await cards.getByRole('button', { name: 'Refresh progress' }).click();
  await expect(cards.getByText('Complete', { exact: true })).toHaveCount(3);
  await expect(cards.getByText('No terminals registered for this branch.')).toBeVisible();
  fail = true;
  await cards.getByRole('button', { name: 'Refresh progress' }).click();
  await expect(cards.getByRole('alert')).toContainText('Could not load setup progress');
  await expect(cards.getByText('Not checked', { exact: true })).toHaveCount(3);
});

test('branch switching keeps progress and terminal registration scoped to the selected branch', async ({ page }) => {
  let releaseFirst;
  await page.route('**/rest/v1/branches?*', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify([{id:'first',code:'A',name:'Outlet A',status:'ACTIVE'},{id:'second',code:'B',name:'Outlet B',status:'ACTIVE'}]),
  }));
  await page.route('**/rest/v1/rpc/get_branch_setup_progress', async route => {
    const {p_branch_id: branch} = route.request().postDataJSON();
    if (branch === 'first') await new Promise(resolve => { releaseFirst = resolve; });
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({
      branch_name:branch === 'first' ? 'Outlet A' : 'Outlet B',
      menu:branch === 'second',checkout:false,staff:false,
      terminals:[{id:branch,code:branch === 'first' ? 'POS-A' : 'POS-B',name:'Register',status:'ACTIVE',registration_status:'REGISTERED',lock_status:'UNLOCKED'}],
    })});
  });
  await page.goto('/tests/e2e/setup-progress-harness.html');
  await expect.poll(() => Boolean(releaseFirst)).toBe(true);
  await page.getByRole('combobox',{name:'Setup branch'}).selectOption('second');
  const setup=page.getByRole('region',{name:'Continue restaurant setup'});
  await expect(setup.getByText('Progress for Outlet B.')).toBeVisible();
  await expect(setup.getByText('POS-B · Register',{exact:true})).toBeVisible();
  await expect(setup.getByText('Registered',{exact:true})).toBeVisible();
  releaseFirst();
  await expect(setup.getByText('Progress for Outlet B.')).toBeVisible();
  await expect(setup.getByText('POS-A · Register',{exact:true})).toHaveCount(0);
  await setup.getByRole('button',{name:'Review POS-B'}).click();
  await expect(page.locator('body')).toHaveAttribute('data-route','terminals');
  await expect(page.locator('body')).toHaveAttribute('data-branch','second');
  await expect(page.locator('body')).toHaveAttribute('data-terminal','second');
});

test('branch-list failure can be retried and restricted terminal details remain hidden', async ({ page }) => {
  let fail = true;
  await page.route('**/rest/v1/branches?*', route => route.fulfill({
    status: fail ? 500 : 200,
    contentType:'application/json',
    body:JSON.stringify(fail ? {message:'Unavailable'} : [{id:'first',code:'A',name:'Outlet A',status:'ACTIVE'}]),
  }));
  await page.route('**/rest/v1/rpc/get_branch_setup_progress', route => route.fulfill({
    status:200,contentType:'application/json',
    body:JSON.stringify({branch_name:'Outlet A',menu:null,checkout:false,staff:null,terminal_access:false,terminals:[]}),
  }));
  await page.goto('/tests/e2e/setup-progress-harness.html');
  const setup=page.getByRole('region',{name:'Continue restaurant setup'});
  await expect(setup.getByRole('alert')).toBeVisible();
  fail=false;
  await setup.getByRole('button',{name:'Refresh progress'}).click();
  await expect(setup.getByText('Progress for Outlet A.')).toBeVisible();
  await expect(setup.getByText('Terminal access is required to view this branch’s devices.')).toBeVisible();
  await expect(setup.getByText('Not checked',{exact:true})).toHaveCount(2);
  await expect(setup.getByText('No terminals registered for this branch.')).toHaveCount(0);
});

test('terminal guidance follows saved activation and lock state', async ({page}) => {
  await page.route('**/rest/v1/branches?*', route => route.fulfill({status:200,contentType:'application/json',body:JSON.stringify([{id:'branch',code:'A',name:'Outlet',status:'ACTIVE'}])}));
  await page.route('**/rest/v1/rpc/get_branch_setup_progress', route => route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({
    branch_name:'Outlet',menu:false,checkout:false,staff:false,terminal_access:true,
    terminals:[{id:'device',code:'POS-1',name:'Register',status:'ACTIVE',registration_status:'UNREGISTERED',lock_status:'LOCKED'}],
  })}));
  await page.goto('/tests/e2e/setup-progress-harness.html');
  const guide=page.getByRole('region',{name:'Continue restaurant setup'});
  await expect(guide.getByText('Generate an activation code and enter it on the device.')).toBeVisible();
  await expect(guide.getByText('Unlock the terminal before staff use it.')).toBeVisible();
  await guide.getByRole('button',{name:'Review POS-1'}).click();
  await expect(page.locator('body')).toHaveAttribute('data-terminal','device');
});
