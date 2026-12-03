import { test, expect } from '@playwright/test';

test('focus and background events preserve unsaved staff permission changes', async ({ page }) => {
  await page.addInitScript(() => { window.permissionsFetched = 0; window.savedPermissions = null; window.failOnce = true; });
  await page.route('**/src/services/admin-user.service*', route => route.fulfill({ contentType: 'application/javascript', body: `
    export const getAdminStaffDetail=async(id)=>({ data:{ id, name:'Amy', staff_code:'A01', role_name:'CASHIER', status:'ACTIVE', branches:[], permissions:[], terminals:[], shifts:[], loginHistory:[] },error:null });
    export const getAdminStaffPermissions=async()=>{window.permissionsFetched++;return {data:{permissions:[{code:'order.view',module:'Orders',label:'View orders',granted:true,roleGranted:true,override:null},{code:'payment.refund',module:'Payments',label:'Refund payments',granted:false,roleGranted:false,override:null}]},error:null};};
    export const saveAdminStaffPermissions=async(id,codes)=>{if(window.failOnce){window.failOnce=false;return {error:{message:'Try again'}};} window.savedPermissions={id,codes};return {data:codes,error:null};};
  ` }));
  await page.goto('/tests/e2e/staff-permission-harness.html');
  await page.getByRole('tab', { name: 'Access & Permissions' }).click();
  await page.getByRole('button', { name: 'Edit Permissions' }).click();
  const view = page.getByRole('checkbox', { name: /View orders/ });
  const refund = page.getByRole('checkbox', { name: /Refund payments/ });
  await view.uncheck();
  await refund.check();
  await page.evaluate(() => { window.dispatchEvent(new Event('focus')); window.dispatchEvent(new Event('admin-staff-updated')); });
  await expect(view).not.toBeChecked();
  await expect(refund).toBeChecked();
  expect(await page.evaluate(() => window.permissionsFetched)).toBe(1);
  await page.getByRole('button', { name: 'Save permissions' }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toHaveText('Try again');
  await expect(refund).toBeChecked();
  await page.getByRole('button', { name: 'Save permissions' }).click();
  await expect.poll(() => page.evaluate(() => window.savedPermissions)).toEqual({ id: 'staff-a', codes: ['payment.refund'] });
  await expect.poll(() => page.evaluate(() => window.permissionsFetched)).toBe(2);
});
