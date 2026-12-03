import assert from 'node:assert/strict';
import { chromium, expect } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { adminSections } from '../src/components/admin/adminNavigation.js';
import { createPosAuditFixture,getLocalPosAppOrigin } from './pos-audit-fixture-local.mjs';
const origin=await getLocalPosAppOrigin(),f=await createPosAuditFixture();let browser;const results=[];
const editors={products:'Add Product',categories:'Add Category',promotions:'Create promotion',vouchers:'Create voucher',users:'Create Staff',roles:'New Role',terminals:'Add terminal',branches:'Create branch',company:'Edit Company'};
try{
 browser=await chromium.launch();const page=await browser.newPage();page.setDefaultTimeout(10000);await page.goto(origin+'/admin');await page.locator('#current-email').fill(f.email);await page.locator('#current-password').fill(f.password);await page.getByRole('button',{name:/sign in/i}).last().click();await page.locator('.admin-shell').waitFor();
 async function snapshot(route,state){const data=await page.locator('#admin-main-content').evaluate(main=>{ const dialogs=[...document.querySelectorAll('dialog[open]')]; main=dialogs.at(-1)||main;
  const visible=node=>node.getClientRects().length>0;
  const label=node=>node.getAttribute('aria-label')||node.getAttribute('title')||node.textContent.trim().replace(/\s+/g,' ');
  return{commands:[...main.querySelectorAll('button,summary,a[href],input[type="submit"]')].filter(visible).map(node=>({tag:node.tagName,label:label(node),disabled:node.disabled||false})),fields:[...main.querySelectorAll('input,select,textarea')].filter(visible).map(node=>({label:node.getAttribute('aria-label')||[...(node.labels||[])].map(label=>label.textContent.trim().replace(/\s+/g,' ')).join(' '),type:node.type,required:node.required,disabled:node.disabled,min:node.getAttribute('min'),max:node.getAttribute('max'),step:node.getAttribute('step'),minLength:node.getAttribute('minlength'),maxLength:node.getAttribute('maxlength'),pattern:node.getAttribute('pattern')}))};
 });results.push({route,state,...data});}
 for(const [route] of adminSections){await page.goto(origin+'/admin#admin/'+route);await page.waitForLoadState('networkidle'); if(editors[route]) await page.getByRole('button',{name:editors[route],exact:true}).first().waitFor({state:'visible'}); await snapshot(route,'initial');
  if(editors[route]){const button=page.getByRole('button',{name:editors[route],exact:true}).first();if(await button.count()&&await button.isEnabled()){await button.click();await snapshot(route,'editor');await page.keyboard.press('Escape');const open=await page.getByRole('dialog').count();results.at(-1).dialogsRemainingAfterEscape=open;}}
 }
 const unnamed=results.flatMap(row=>row.commands.filter(command=>!command.label).map(command=>({route:row.route,state:row.state,...command})));console.log(JSON.stringify({verification:unnamed.length?'VERIFIED FAIL':'VERIFIED PASS',routes:adminSections.length,states:results.length,commands:results.reduce((n,row)=>n+row.commands.length,0),unnamedCommands:unnamed},null,2));if(unnamed.length)process.exitCode=1;
}catch(error){results.push({verification:'VERIFIED FAIL',message:f.sanitize(error.message)});console.error('VERIFIED FAIL:',f.sanitize(error.message));process.exitCode=1;}finally{await browser?.close();await f.cleanup();await mkdir('test-results/frontend-followup',{recursive:true});await writeFile('test-results/frontend-followup/control-inventory.json',JSON.stringify(results,null,2));}
