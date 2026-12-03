import { test, expect } from '@playwright/test';
async function setup(page) {
  await page.route('**/src/repositories/organization.repository*', route => route.fulfill({ contentType: 'application/javascript', body: `
    const rows=[{id:'a',code:'OUT_A',name:'Branch A',phone:'+60123456789',address:'Address A',timezone:'Asia/Kuala_Lumpur',status:'ACTIVE',revision:1,currency_code:'MYR',configuration:{}},{id:'b',code:'OUT_B',name:'Branch B',phone:'+60123456789',address:'Address B',timezone:'Asia/Kuala_Lumpur',status:'ACTIVE',revision:1,currency_code:'MYR',configuration:{}}];
    export async function fetchBranches(){if(window.loadError)throw Error('Branch list unavailable');if(window.deferList)return new Promise(resolve=>window.releaseList=()=>resolve({data:rows}));return {data:window.empty?[]:rows.map(r=>({...r}))};}
    export async function persistBranch(form){window.branchSaves.push(form);if(window.nullSave)return {data:null};if(window.wrongId)return {data:{...form,id:'b'}};if(window.deferSave)return new Promise(resolve=>window.releaseBranch=()=>resolve({data:{...form,id:form.id||'new',revision:2}}));return {data:{...form,id:form.id||'new',revision:2}};}
    export async function fetchCompanies(){return {data:[]};}
    export async function persistCompany(){return {data:{}};}
    export async function fetchBranchManagement(){return {error:Error('Branch detail unavailable')};}
    export async function persistBranchConfiguration(){return {error:Error('Denied')};}
    export async function fetchTerminals(){return {data:[]};}
  ` }));
  await page.addInitScript(() => window.branchSaves=[]);
  await page.goto('/tests/e2e/branches-harness.html');
}
const card=(page,name)=>page.locator('article').filter({hasText:name});
test('null save is an error and keeps branch editor open',async({page})=>{
  await setup(page);await card(page,'Branch A').getByRole('button',{name:'Edit',exact:true}).click();
  await page.evaluate(()=>window.nullSave=true);await page.getByRole('button',{name:'Save branch',exact:true}).click();
  await expect(page.getByRole('alert')).toContainText('confirm');
  await expect(page.getByRole('heading',{name:'Edit branch',exact:true})).toBeVisible();
});
test('same-tick duplicate submits are prevented',async({page})=>{
  await setup(page);await card(page,'Branch A').getByRole('button',{name:'Edit',exact:true}).click();
  await page.evaluate(()=>window.deferSave=true);
  await page.locator('form').evaluate(form=>{form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));});
  expect(await page.evaluate(()=>window.branchSaves.length)).toBe(1);
  await expect(page.getByRole('button',{name:'Cancel',exact:true})).toBeDisabled();
  await page.evaluate(()=>window.releaseBranch());
});
test('deactivation names the correct branch and supports cancellation',async({page})=>{
  await setup(page);await card(page,'Branch A').getByRole('button',{name:'Edit',exact:true}).click();
  await page.getByRole('combobox',{name:'Status',exact:true}).selectOption('INACTIVE');
  let confirmation='';page.once('dialog',async dialog=>{confirmation=dialog.message();await dialog.dismiss();});
  await page.getByRole('button',{name:'Save branch',exact:true}).click();
  expect(confirmation).toContain('OUT_A');expect(confirmation).toContain('historical');
  expect(await page.evaluate(()=>window.branchSaves.length)).toBe(0);
});
test('list failure is not displayed as an empty branch list',async({page})=>{
  await page.addInitScript(()=>window.loadError=true);await setup(page);
  await expect(page.getByRole('alert')).toContainText('Branch list unavailable');
  await expect(page.getByText('No branches available.')).toHaveCount(0);
  await page.evaluate(()=>window.loadError=false);await page.getByRole('button',{name:'Retry',exact:true}).click();
  await expect(page.locator('article')).toHaveCount(2);
});

test('pending list has a loading state and prevents premature creation',async({page})=>{
  await page.addInitScript(()=>window.deferList=true);await setup(page);
  await expect(page.getByRole('status')).toContainText('Loading branches');
  await expect(page.getByRole('button',{name:'Create branch',exact:true})).toBeDisabled();
  await expect(page.getByText('No branches available.')).toHaveCount(0);
  await page.evaluate(()=>window.releaseList());await expect(page.locator('article')).toHaveCount(2);
});
test('empty branch list and phone layout are clear',async({page})=>{
  await page.setViewportSize({width:360,height:640});await page.addInitScript(()=>window.empty=true);await setup(page);
  await expect(page.getByText('No branches available.')).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.getByRole('button',{name:'Create branch',exact:true}).click();
  await page.getByLabel('Branch name',{exact:true}).fill('   ');
  await page.getByLabel('Branch code / Outlet ID',{exact:true}).fill('VALID');
  await page.getByLabel('Phone number',{exact:true}).fill('123');
  await page.getByLabel('Street address line 1',{exact:true}).fill('Address');
  await page.getByRole('button',{name:'Save branch',exact:true}).click();
  await expect(page.getByRole('alert')).toContainText('Enter a name');
  expect(await page.evaluate(()=>window.branchSaves.length)).toBe(0);
});
test('wrong branch save response never closes another branch editor',async({page})=>{
  await setup(page);await card(page,'Branch A').getByRole('button',{name:'Edit',exact:true}).click();
  await page.evaluate(()=>window.wrongId=true);await page.getByRole('button',{name:'Save branch',exact:true}).click();
  await expect(page.getByRole('alert')).toContainText('confirm');await expect(page.getByLabel('Branch name',{exact:true})).toHaveValue('Branch A');
});
