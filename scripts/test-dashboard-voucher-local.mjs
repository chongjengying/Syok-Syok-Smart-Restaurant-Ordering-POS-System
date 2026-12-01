import assert from 'node:assert/strict';
import { chromium, expect } from '@playwright/test';
import { createPosAuditFixture, getLocalPosAppOrigin } from './pos-audit-fixture-local.mjs';
const origin = await getLocalPosAppOrigin();
const f=await createPosAuditFixture(); let browser;
try {
 browser=await chromium.launch(); const page=await browser.newPage(); page.setDefaultTimeout(15000);
 const errors=[]; page.on('pageerror',e=>errors.push(f.sanitize(e.message))); page.on('dialog',d=>d.accept());
 await page.goto(`${origin}/admin`); await page.locator('#current-email').fill(f.email); await page.locator('#current-password').fill(f.password);
 const started=Date.now(); await page.getByRole('button',{name:/sign in/i}).last().click();
 if(!process.argv.includes('--voucher-only')) {
 await expect(page.locator('.admin-dashboard-metrics')).toBeVisible({timeout:10000});
 console.log(`VERIFIED PASS: authenticated dashboard renders in ${Date.now()-started}ms`);
 }
 const [voucher]=await f.admin('/rest/v1/vouchers','POST',{company_id:f.company.id,branch_id:f.branch.id,code:`FIX-${f.suffix}`,name:'Status regression',voucher_type:'FIXED',value:5,min_spend:0,status:'ACTIVE',starts_at:'2026-01-01T00:00:00Z',expires_at:'2027-12-31T00:00:00Z'});
 await page.goto(`${origin}/admin#admin/vouchers`);
 const row=page.getByRole('row').filter({hasText:voucher.code}); await expect(row).toBeVisible();
 const pattern='**/rest/v1/vouchers*'; let patches=0; let release;
 await page.route(pattern,async route=>{if(route.request().method()!=='PATCH')return route.continue();patches++;await new Promise(r=>release=r);await route.fulfill({status:403,json:{message:'Permission denied for voucher status',code:'42501'}});});
 await row.getByRole('button',{name:'Disable',exact:true}).click();
 await expect.poll(()=>patches).toBe(1);
 // Release before assertions so a failing test cannot leave a routed request pending.
 const disabled=await row.getByRole('button',{name:/Disable|Updating/}).isDisabled(); release();
 await expect(page.getByRole('alert')).toContainText('Permission denied');
 assert.ok(disabled,'Status action must be disabled while pending');
 await expect(page.getByText('Voucher disabled.',{exact:true})).toHaveCount(0);
 assert.equal((await f.service(`/rest/v1/vouchers?id=eq.${voucher.id}&select=status`))[0].status,'ACTIVE');
 await page.unroute(pattern);
 await row.getByRole('button',{name:'Disable',exact:true}).click(); await expect(page.getByText('Voucher disabled.',{exact:true})).toBeVisible();
 assert.equal((await f.service(`/rest/v1/vouchers?id=eq.${voucher.id}&select=status`))[0].status,'DISABLED');
 await page.reload(); await expect(row.getByRole('button',{name:'Enable',exact:true})).toBeVisible();
 await row.getByRole('button',{name:'Enable',exact:true}).click(); await expect(page.getByText('Voucher enabled.',{exact:true})).toBeVisible();
 assert.equal((await f.service(`/rest/v1/vouchers?id=eq.${voucher.id}&select=status`))[0].status,'ACTIVE');
 await page.route(pattern,route=>route.request().method()==='PATCH'?route.abort('failed'):route.continue());
 await row.getByRole('button',{name:'Disable',exact:true}).click(); await expect(page.getByRole('alert')).toBeVisible(); await expect(row.getByRole('button',{name:'Disable',exact:true})).toBeEnabled();
 assert.equal((await f.service(`/rest/v1/vouchers?id=eq.${voucher.id}&select=status`))[0].status,'ACTIVE');
 assert.deepEqual(errors,[]);
 console.log('VERIFIED PASS: authenticated voucher 403/network failure, pending guard, real disable/enable and reload persistence');
} catch(e){console.error('VERIFIED FAIL:',f.sanitize(e.message));process.exitCode=1;} finally {await browser?.close();await f.cleanup();}
