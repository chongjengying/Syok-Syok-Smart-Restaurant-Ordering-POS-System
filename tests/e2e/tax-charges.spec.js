import {test,expect} from '@playwright/test';
async function setup(page,query=''){
 await page.addInitScript(()=>{window.taxSaves=[];window.branchRequests=[];});
 await page.route('**/src/services/organization.service*',route=>route.fulfill({contentType:'application/javascript',body:`
 const data=id=>({branch:{id,name:'Outlet '+id.toUpperCase(),code:id.toUpperCase(),status:'ACTIVE',revision:1,configuration:{}},company:{name:'QA company'},settings:{tax_enabled:true,tax_name:'SST',tax_rate:id==='a'?6:8,tax_mode:'EXCLUSIVE',service_charge_enabled:true,service_charge_name:'Service charge',service_charge_rate:10,service_charge_order_types:['DINE_IN'],rounding_rule:'NONE',currency_code:'MYR',timezone:'Asia/Kuala_Lumpur'},terminals:[],staff:[],tables:[],audit:[],activeTerminalCount:0,activeStaffCount:0});
 export function getBranchManagement(id){if(window.loadError)return Promise.reject(Error('Branch configuration unavailable'));if(window.deferBranch===id)return new Promise(resolve=>window.branchRequests.push({id,resolve:()=>resolve({data:data(id)})}));return Promise.resolve({data:window.badResponse?{branch:{id}}:data(id)});}
 export function saveBranchConfiguration(id,patch,revision){window.taxSaves.push({id,patch,revision});if(window.saveError)return Promise.reject(Error('Network save failure'));if(window.nullSave)return Promise.resolve({data:null}); const saved={...data(id),branch:{...data(id).branch,revision:2},settings:{...data(id).settings,...patch}};if(window.deferSave)return new Promise(resolve=>window.releaseSave=()=>resolve({data:saved}));return Promise.resolve({data:saved});}
 `}));
 await page.route('**/src/services/systemSettings.service*',route=>route.fulfill({contentType:'application/javascript',body:`
 const saved={revision:1,canEdit:true,restaurantInfo:{restaurantName:'QA',branchCode:'QA'},logoPath:'',taxEnabled:true,taxName:'SST',taxRate:6,taxMode:'EXCLUSIVE',serviceChargeEnabled:true,serviceChargeName:'Service charge',serviceChargeRate:10,serviceChargeOrderTypes:['DINE_IN'],currencyCode:'MYR',currencySymbol:'RM',decimalPlaces:2,roundingRule:'NONE',timezone:'Asia/Kuala_Lumpur',defaultLanguage:'en',enabledLanguages:['en'],receiptConfig:{},backupConfig:{},printers:[],stations:[],numbering:[],integrations:[],categories:[]};
 export async function getSystemSettings(){if(window.loadError)throw Error('Settings unavailable');return{data:saved};}
 export async function saveSystemSettings(payload){window.taxSaves.push(payload);if(window.saveError)throw Error('Settings save failed');return{data:{...payload,revision:2}};}
 export async function uploadSystemLogo(){return{error:Error('Unused')};} export const testPrinterConfiguration=()=>({});export const testIntegrationConfiguration=()=>({});
 `}));
 await page.route('**/src/components/admin/TerminalManagement*', route=>route.fulfill({contentType:'application/javascript',body:'export default function UnusedPanel(){return null;}'}));
 await page.route('**/src/components/admin/StaffAssignmentPanel*', route=>route.fulfill({contentType:'application/javascript',body:'export default function UnusedPanel(){return null;}'}));
 await page.goto('/tests/e2e/tax-charges-harness.html'+query);
 if(!query.includes('global')){await page.getByRole('heading',{name:'A — Outlet A',exact:true}).waitFor();await page.getByRole('button',{name:'Tax & receipt',exact:true}).click();}
}

test('branch rate input preserves empty input and rejects invalid values before persistence',async({page})=>{
 await setup(page); const input=page.getByRole('spinbutton',{name:'Tax rate (%)',exact:true});
 await input.fill('');await expect(input).toHaveValue('');
 await page.getByRole('button',{name:'Save branch settings',exact:true}).click();
 await expect(page.getByRole('alert')).toContainText('rate');expect(await page.evaluate(()=>window.taxSaves.length)).toBe(0);
 for(const value of ['-1','100.00001','101','999999999']){await input.fill(value);await page.getByRole('button',{name:'Save branch settings',exact:true}).click();expect(await page.evaluate(()=>window.taxSaves.length)).toBe(0);}
});

test('branch save persists numeric rates separately and snapshots stay unchanged',async({page})=>{
 await setup(page); await page.getByRole('spinbutton',{name:'Tax rate (%)',exact:true}).fill('6.1250');
 await page.getByRole('spinbutton',{name:'Service charge rate (%)',exact:true}).fill('8.5');
 await page.getByRole('button',{name:'Save branch settings',exact:true}).click();
 await expect(page.getByText('Branch updated successfully.',{exact:true})).toBeVisible();
 expect(await page.evaluate(()=>window.taxSaves[0])).toMatchObject({id:'a',revision:1,patch:{tax_rate:6.125,service_charge_rate:8.5}});
 await expect(page.getByRole('region',{name:'Price summary'})).toContainText('RM 104.40');
 await expect(page.locator('.thermal-receipt')).toContainText('104.40');
});

test('late branch response cannot replace another branch configuration',async({page})=>{
 await setup(page);await page.evaluate(()=>window.deferBranch='b');await page.getByRole('button',{name:'Outlet B',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>window.branchRequests.length)).toBe(1);await page.getByRole('button',{name:'Outlet A',exact:true}).click();
 await expect(page.getByRole('heading',{name:'A — Outlet A',exact:true})).toBeVisible();await page.evaluate(()=>window.branchRequests[0].resolve());
 await expect(page.getByRole('heading',{name:'B — Outlet B',exact:true})).toHaveCount(0);
});

test('tax configuration preview shows discount base and separate charges',async({page})=>{
 await setup(page);const preview=page.getByRole('region',{name:'Tax and service charge example'});
 await expect(preview).toBeVisible();await preview.getByLabel('Example subtotal').fill('100');await preview.getByLabel('Example discount').fill('10');
 await expect(preview).toContainText('Eligible subtotalRM 90.00');await expect(preview).toContainText('TaxRM 5.40');await expect(preview).toContainText('Service chargeRM 9.00');await expect(preview).toContainText('TotalRM 104.40');
});

test('missing branch save confirmation never reports success',async({page})=>{
 await setup(page);await page.evaluate(()=>window.nullSave=true);await page.getByRole('spinbutton',{name:'Tax rate (%)',exact:true}).fill('7');await page.getByRole('button',{name:'Save branch settings',exact:true}).click();
 await expect(page.getByRole('alert')).toBeVisible();await expect(page.getByText('Branch updated successfully.',{exact:true})).toHaveCount(0);
});

test('global tax editor does not silently convert empty rate to zero',async({page})=>{
 await setup(page,'?global');await page.getByRole('spinbutton',{name:'Tax Rate (%)',exact:true}).fill('');await expect(page.getByRole('spinbutton',{name:'Tax Rate (%)',exact:true})).toHaveValue('');
});

test('global save exceptions clear busy state and preserve draft',async({page})=>{
 await setup(page,'?global');await page.evaluate(()=>window.saveError=true);await page.getByRole('spinbutton',{name:'Tax Rate (%)',exact:true}).fill('8');page.on('dialog',dialog=>dialog.accept());
 await page.getByRole('button',{name:'Save Tax & Charges',exact:true}).click();await expect(page.getByRole('alert')).toContainText('Settings save failed');await expect(page.getByRole('button',{name:'Save Tax & Charges',exact:true})).toBeEnabled();
});

test('branch toggles and example order type respect applicability and inclusive tax',async({page})=>{
 await setup(page);const preview=page.getByRole('region',{name:'Tax and service charge example'});
 await page.getByRole('checkbox',{name:'Tax enabled',exact:true}).uncheck();
 await expect(preview).toContainText('TotalRM 99.00');
 await page.getByRole('checkbox',{name:'Service charge enabled',exact:true}).uncheck();await expect(preview).toContainText('TotalRM 90.00');
 await page.getByRole('checkbox',{name:'Tax enabled',exact:true}).check();await expect(preview).toContainText('TotalRM 95.40');
 await page.getByRole('checkbox',{name:'Service charge enabled',exact:true}).check();
 await preview.getByLabel('Example order type').selectOption('TAKEAWAY');await expect(preview).toContainText('TotalRM 95.40');
 await page.getByRole('checkbox',{name:'Service charge: Takeaway',exact:true}).check();await expect(preview).toContainText('TotalRM 104.40');
 await page.getByRole('combobox',{name:'Tax calculation',exact:true}).selectOption('INCLUSIVE');
 await expect(preview).toContainText('Tax (included)RM 5.09');await expect(preview).toContainText('TotalRM 99.00');
});

test('branch save blocks duplicates, handles rejection and keeps pending branch data isolated',async({page})=>{
 await setup(page);await page.evaluate(()=>window.deferSave=true);await page.getByRole('spinbutton',{name:'Tax rate (%)',exact:true}).fill('7');
 await page.getByRole('button',{name:'Save branch settings',exact:true}).dblclick();await expect.poll(()=>page.evaluate(()=>window.taxSaves.length)).toBe(1);
 await page.getByRole('button',{name:'Outlet B',exact:true}).click();await expect(page.getByRole('heading',{name:'B — Outlet B',exact:true})).toBeVisible();
 await page.evaluate(()=>window.releaseSave());await expect(page.getByRole('heading',{name:'A — Outlet A',exact:true})).toHaveCount(0);
 await expect(page.getByRole('spinbutton',{name:'Tax rate (%)',exact:true})).toHaveValue('8');
 await page.evaluate(()=>{window.deferSave=false;window.saveError=true;});await page.getByRole('spinbutton',{name:'Tax rate (%)',exact:true}).fill('9');
 await page.getByRole('button',{name:'Save branch settings',exact:true}).click();await expect(page.getByRole('alert')).toContainText('Network save failure');await expect(page.getByRole('spinbutton',{name:'Tax rate (%)',exact:true})).toHaveValue('9');
});

test('read-only rates cannot be changed and malformed configuration never shows defaults',async({page})=>{
 await setup(page,'?readOnly');await expect(page.getByRole('spinbutton',{name:'Tax rate (%)',exact:true})).toBeDisabled();
 await page.evaluate(()=>window.badResponse=true);await page.getByRole('button',{name:'Outlet B',exact:true}).click();await expect(page.getByRole('alert')).toContainText('configuration is incomplete');
 await expect(page.getByRole('spinbutton',{name:'Tax rate (%)',exact:true})).toHaveCount(0);
});

test('global save confirmation cancellation preserves dirty values without persisting',async({page})=>{
 await setup(page,'?global');await page.getByRole('spinbutton',{name:'Tax Rate (%)',exact:true}).fill('7');page.once('dialog',dialog=>dialog.dismiss());
 await page.getByRole('button',{name:'Save Tax & Charges',exact:true}).click();expect(await page.evaluate(()=>window.taxSaves.length)).toBe(0);
 await expect(page.getByRole('spinbutton',{name:'Tax Rate (%)',exact:true})).toHaveValue('7');
 await page.getByRole('button',{name:'Reset Tax & Charges',exact:true}).click();await expect(page.getByRole('spinbutton',{name:'Tax Rate (%)',exact:true})).toHaveValue('6');
});

test('global edit permission matches the existing platform administrator guard',async({page})=>{
 await setup(page,'?global');
 await page.route('**/rest/v1/rpc/get_system_administration',route=>route.fulfill({contentType:'application/json',body:JSON.stringify({canEdit:true})}));
 await page.route('**/rest/v1/rpc/is_platform_administrator',route=>route.fulfill({contentType:'application/json',body:'false'}));
 expect(await page.evaluate(async()=>{const m=await import('/src/repositories/systemSettings.repository.ts');return(await m.fetchSystemSettings()).data.canEdit;})).toBe(false);
 await page.route('**/rest/v1/rpc/is_platform_administrator',route=>route.fulfill({contentType:'application/json',body:'true'}));
 expect(await page.evaluate(async()=>{const m=await import('/src/repositories/systemSettings.repository.ts');return(await m.fetchSystemSettings()).data.canEdit;})).toBe(true);
});

test('historical inclusive tax is labelled included rather than an extra charge',async({page})=>{
 await setup(page,'?inclusive');await expect(page.getByRole('region',{name:'Price summary'})).toContainText(/SST.*included/i);
 await expect(page.getByRole('region',{name:'Price summary'})).toContainText('RM 99.00');
 await expect(page.locator('.thermal-receipt')).toContainText(/SST.*included/i);
});

test('unsaved branch tax changes can cancel admin navigation',async({page})=>{
 await setup(page);await page.getByRole('spinbutton',{name:'Tax rate (%)',exact:true}).fill('7');page.once('dialog',dialog=>dialog.dismiss());
 expect(await page.evaluate(()=>window.dispatchEvent(new Event('before-admin-navigate',{cancelable:true})))).toBe(false);
 await expect(page.getByRole('spinbutton',{name:'Tax rate (%)',exact:true})).toHaveValue('7');
});

test('missing raw financial settings are rejected instead of becoming false and zero defaults',async({page})=>{
 await setup(page,'?global');await page.unroute('**/src/services/systemSettings.service*');
 await page.route('**/rest/v1/rpc/get_system_administration',route=>route.fulfill({contentType:'application/json',body:JSON.stringify({canEdit:true,revision:1,tax_enabled:false})}));
 await page.route('**/rest/v1/rpc/is_platform_administrator',route=>route.fulfill({contentType:'application/json',body:'false'}));
 const result=await page.evaluate(async()=>{const m=await import('/src/services/systemSettings.service.ts?validationProbe=1');const result=await m.getSystemSettings();return{data:result.data,message:result.error?.message};});
 expect(result.data).toBe(null);expect(result.message).toContain('configuration is incomplete');
});

test('tax configuration and examples fit phone, tablet and desktop layouts',async({page},testInfo)=>{
 await setup(page);
 for(const width of [390,768,1440]){await page.setViewportSize({width,height:1000});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:testInfo.outputPath('tax-charges-'+width+'.png'),fullPage:true});}
});
