import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium, expect } from '@playwright/test';
import { createPosAuditFixture, getLocalPosAppOrigin } from './pos-audit-fixture-local.mjs';
import { REPORT_DEFINITIONS } from '../src/features/reports/config/reportDefinitions.js';
import { buildReportSummary } from '../src/features/reports/utils/reportSummary.js';
const origin=await getLocalPosAppOrigin(),f=await createPosAuditFixture();
const date=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kuala_Lumpur'}).format(new Date());
const out='test-results/frontend-followup';await mkdir(out,{recursive:true});
const results=[],reports={};let browser;
const cents=value=>Math.round(Number(value||0)*100);
const sum=(rows,key)=>rows.reduce((total,row)=>total+cents(row[key]),0);
try{
 const [managerRole]=await f.service(`/rest/v1/roles?company_id=eq.${f.company.id}&name=eq.MANAGER&select=id`);
 const managerGrants=await f.service(`/rest/v1/role_permissions?role_id=eq.${managerRole.id}&select=permissions(code)`);
 await f.rpc('set_role_permissions',{p_role_id:managerRole.id,p_permission_codes:[...new Set([...managerGrants.map(row=>row.permissions.code),'order.cancel','order.manage','payment.refund'])]});
 const auth=await f.request('/auth/v1/signup',{token:f.local.ANON_KEY,method:'POST',body:{}});f.secrets.push(auth.access_token,auth.refresh_token);
 const device=crypto.randomUUID()+crypto.randomUUID();const activation=await f.request('/rest/v1/rpc/activate_terminal_with_code',{token:auth.access_token,method:'POST',body:{p_code:f.activation.code,p_device_identifier:device,p_device_name:'Report reconciliation fixture'}});f.secrets.push(activation.terminalCredential);
 const pos=(path,method='GET',body,expected)=>f.request(path,{token:auth.access_token,proof:activation.terminalCredential,method,body,expected});
 const rpc=(name,body,expected)=>pos('/rest/v1/rpc/'+name,'POST',body,expected);
 await rpc('resolve_authenticated_terminal',{p_device_identifier:device});
 const login=async role=>{const staff=f.staff[role];await pos('/functions/v1/staff-pin-session','POST',{staffId:staff.id,pin:staff.temporaryPin});await rpc('set_authenticated_terminal_staff_pin',{p_staff_id:staff.id,p_pin:staff.pin});await pos('/functions/v1/staff-pin-session','POST',{staffId:staff.id,pin:staff.pin});};
 await login('CASHIER');await rpc('open_cashier_shift',{p_opening_float:0});
 const [product]=await f.service('/rest/v1/products','POST',{category_id:f.category.id,company_id:f.company.id,branch_id:f.branch.id,product_name:'Report meal',sell_price:9.90,cost_price:3,status:true,is_available:true});
 async function draft(quantity=1,productId=product.id){const [table]=await f.service('/rest/v1/restaurant_tables','POST',{branch_id:f.branch.id,table_number:'QR-'+crypto.randomUUID().slice(0,8),capacity:2,status:'AVAILABLE',is_active:true});const order=await rpc('create_pos_draft',{p_dining_mode:'dine-in',p_table_id:table.id,p_idempotency_key:crypto.randomUUID()});await rpc('replace_pos_draft_items',{p_order_id:order.id,p_items:[{productId,quantity,optionIds:[]}],p_expected_version:0});return order.id;}
 const first=await draft();await rpc('submit_pos_order',{p_order_id:first,p_idempotency_key:crypto.randomUUID()});
 const [order]=await f.service(`/rest/v1/orders?id=eq.${first}&select=id,total,subtotal,tax,service_charge,user_id`);assert.equal(cents(order.total),1148);assert.equal(cents(order.subtotal),990);assert.equal(cents(order.tax),59);assert.equal(cents(order.service_charge),99);
 const paymentRequest={p_order_id:first,p_payment_method:'CASH',p_requested_amount:order.total,p_idempotency_key:crypto.randomUUID(),p_provider_id:null,p_payment_reference:null,p_received_amount:order.total};
 await rpc('complete_pos_payment',paymentRequest);await rpc('complete_pos_payment',paymentRequest);
 const promotion=await f.rpc('save_admin_promotion',{p_id:null,p_payload:{name:'Report buy two get one',promotion_type:'BUY_X_GET_Y',discount_value:0,status:'ACTIVE',branch_id:f.branch.id,minimum_spend:0,minimum_quantity:0,days_of_week:[]},p_targets:[{target_type:'BUY_PRODUCT',product_id:product.id,required_quantity:2},{target_type:'GET_PRODUCT',product_id:product.id,required_quantity:1}]});
 const second=await draft(3);await rpc('submit_pos_order',{p_order_id:second,p_idempotency_key:crypto.randomUUID()});
 for(const amount of [5,17.97]){
  const request={p_order_id:second,p_split_type:'AMOUNT',p_payment_method:'CASH',p_amount:amount,p_received_amount:amount,p_item_allocations:[],p_bill_id:null,p_idempotency_key:crypto.randomUUID(),p_provider:'CASH_REGISTER',p_transaction_reference:null,p_provider_id:null};
  await rpc('process_pos_split_payment',request);await rpc('process_pos_split_payment',request);
 }
 const cancelled=await draft();await login('MANAGER');await rpc('cancel_pos_order',{p_order_id:cancelled,p_reason:'Disposable report cancellation',p_device_context:{source:'local report fixture'}});
 await rpc('refund_pos_order',{p_order_id:first,p_reason:'Disposable partial refund',p_idempotency_key:crypto.randomUUID(),p_amount:3,p_items:[]});
 const orders=await f.service(`/rest/v1/orders?branch_id=eq.${f.branch.id}&select=id,status,total,subtotal,discount,tax,service_charge,user_id`);
 const payments=await f.service(`/rest/v1/payments?order_id=in.(${orders.map(row=>row.id).join(',')})&select=id,order_id,status,amount,payment_method`);
 const refunds=await f.service(`/rest/v1/refunds?branch_id=eq.${f.branch.id}&select=id,order_id,status,amount`);
 const batches=await f.service(`/rest/v1/order_item_batches?order_id=in.(${orders.map(row=>row.id).join(',')})&select=id,order_id,status`);
 const paid=payments.filter(row=>row.status==='PAID');assert.equal(sum(paid,'amount'),3445);assert.equal(sum(refunds.filter(row=>row.status==='COMPLETED'),'amount'),300);
 assert.equal(paid.length,3,'Identical full/split payment retries must not create additional payments');
 const receipts={};
 for(const orderId of [first,second]){
  const source=orders.find(row=>row.id===orderId);const document=await f.rpc('get_pos_receipt',{p_order_id:orderId});const receipt=document.receipt;
  assert.ok(receipt?.id);assert.equal(receipt.order_id,orderId);
  for(const key of ['subtotal','discount','tax','service_charge','total'])assert.equal(cents(receipt[key]),cents(source[key]),'Receipt/order mismatch: '+key);
  assert.equal(cents(receipt.paid_amount),sum(paid.filter(row=>row.order_id===orderId),'amount'));
  assert.equal(cents(receipt.financial_snapshot.total),cents(source.total));assert.equal(cents(receipt.financial_snapshot.serviceCharge),cents(source.service_charge));
  assert.equal(sum(receipt.payments_snapshot,'amount'),cents(source.total));
  assert.equal(receipt.payments_snapshot.length,paid.filter(row=>row.order_id===orderId).length);
  assert.ok(receipt.line_items_snapshot.length>0);receipts[orderId]=document;
 }
 const discounted=orders.find(row=>row.id===second);
 assert.equal(cents(discounted.subtotal),2970);assert.equal(cents(discounted.discount),990);assert.equal(cents(discounted.tax),119);assert.equal(cents(discounted.service_charge),198);assert.equal(cents(discounted.total),2297);
 results.push({scenario:'Order → discount → tax → service → full/split payment/retry → receipt',verification:'VERIFIED PASS'});
 console.log('VERIFIED PASS: real order/discount/charges/payment/receipt reconciliation and replay safety');
 const summaryBefore=await f.rpc('get_pos_report_summary_v2',{p_report_id:'daily-sales',p_date_from:date,p_date_to:date});
 await f.rpc('archive_promotion_admin',{p_promotion_id:promotion.id});
 const management=await f.rpc('get_branch_management',{p_branch_id:f.branch.id});
 await f.rpc('save_branch_configuration',{p_branch_id:f.branch.id,p_expected_revision:management.branch.revision,p_patch:{tax_enabled:false,service_charge_enabled:false}});
 for(const orderId of [first,second]){
  assert.deepEqual(await f.rpc('get_pos_receipt',{p_order_id:orderId}),receipts[orderId],'Historical receipt changed after settings/promotion change');
  const [after]=await f.service(`/rest/v1/orders?id=eq.${orderId}&select=id,status,total,subtotal,discount,tax,service_charge,user_id`);
  assert.deepEqual(after,orders.find(row=>row.id===orderId),'Paid order snapshot was rewritten');
 }
 const summaryAfter=await f.rpc('get_pos_report_summary_v2',{p_report_id:'daily-sales',p_date_from:date,p_date_to:date});
 for(const key of ['grossSales','discountAmount','netSales','taxAmount','serviceCharge','totalCollected','refundAmount'])assert.equal(cents(summaryAfter[key]),cents(summaryBefore[key]),'Historical report changed: '+key);
 results.push({scenario:'Paid order, receipt and sales report immutability after tax-disable and promotion archival',verification:'VERIFIED PASS'});
 console.log('VERIFIED PASS: paid order/receipt/report history unchanged after configuration changes');

 for(const id of Object.keys(REPORT_DEFINITIONS)){
  try{
   let offset=0,rows=[],total=0;do{const page=await f.rpc('get_pos_report_page_v1',{p_report_id:id,p_date_from:date,p_date_to:date,p_search:null,p_sort_key:null,p_sort_direction:'asc',p_limit:100,p_offset:offset});rows.push(...page.rows);total=Number(page.total);offset+=page.rows.length;if(!page.rows.length)break;}while(offset<total);
   const summary=await f.rpc('get_pos_report_summary_v2',{p_report_id:id,p_date_from:date,p_date_to:date});const cards=buildReportSummary(id,rows,summary);reports[id]={rows,summary,cards};
   if(id==='daily-sales'){assert.equal(sum(rows,'amount_paid'),3445);assert.equal(cents(summary.netSales),2970);assert.equal(cents(summary.totalCollected),3145);assert.equal(Number(summary.orderCount),2);assert.equal(cents(summary.discountAmount),990);assert.equal(cents(summary.taxAmount),178);assert.equal(cents(summary.serviceCharge),297);}
   if(id==='payments'){assert.equal(sum(rows.filter(row=>row.payment_status==='PAID'),'payment_amount'),3445);assert.equal(sum(rows,'refunded_amount'),300);}
   if(id==='product-sales'||id==='category-sales'){assert.equal(rows.reduce((n,row)=>n+Number(row.quantity_sold),0),4);assert.equal(sum(rows,'gross_sales'),3960);assert.equal(sum(rows,'net_sales'),2970);}
   if(id==='hourly-sales'){assert.equal(sum(rows,'net_sales'),3445);assert.equal(rows.reduce((n,row)=>n+Number(row.order_count),0),2);assert.equal(rows.reduce((n,row)=>n+Number(row.quantity_sold),0),4,'Split tender duplicated hourly sold quantity');}
   if(id==='staff-sales'){assert.equal(sum(rows,'gross_sales'),3960);assert.equal(sum(rows,'net_sales'),3445);assert.equal(rows.reduce((n,row)=>n+Number(row.total_orders),0),2);assert.equal(rows.reduce((n,row)=>n+Number(row.items_sold),0),4,'Split tender duplicated staff sold quantity');}
   if(id==='refunds'){assert.equal(rows.length,1);assert.equal(sum(rows,'refund_amount'),300);}
   if(id==='cancellations'){assert.ok(rows.some(row=>row.order_number));assert.equal(new Set(rows.map(row=>row.order_number)).size,1);assert.equal(sum(rows,'cancelled_amount'),1148);}
   if(id==='order-transactions'){assert.equal(rows.length,3);assert.equal(sum(rows.filter(row=>row.payment_status==='PAID'),'grand_total'),3445);}
   if(id==='kitchen-performance'){assert.equal(rows.length,batches.length);assert.deepEqual(new Set(rows.map(row=>row.batch_id)),new Set(batches.map(row=>row.id)));}
   results.push({report:id,verification:'VERIFIED PASS',rows:rows.length});console.log('VERIFIED PASS:',id);
  }catch(error){results.push({report:id,verification:'VERIFIED FAIL',message:f.sanitize(error.message)});console.error('VERIFIED FAIL:',id,f.sanitize(error.message));process.exitCode=1;}
 }
 browser=await chromium.launch();const page=await browser.newPage();await page.goto(origin+'/admin');await page.locator('#current-email').fill(f.email);await page.locator('#current-password').fill(f.password);await page.getByRole('button',{name:/sign in/i}).last().click();await page.locator('.admin-shell').waitFor();await page.goto(origin+'/admin#admin/reports');
 for(const [id,definition]of Object.entries(REPORT_DEFINITIONS)){
  await page.getByRole('button',{name:definition.title,exact:true}).click();await page.getByRole('button',{name:'Generate Preview',exact:true}).click();await expect(page.getByRole('navigation',{name:'Report pagination'})).toContainText(`of ${reports[id]?.rows.length||0}`);await expect(page.getByRole('alert')).toHaveCount(0);if(id==='daily-sales'){await expect(page.getByText('Net Sales',{exact:true}).locator('..')).toContainText('29.70');await expect(page.getByText('Total Collected',{exact:true}).locator('..')).toContainText('31.45');}
  if(id==='hourly-sales')await expect(page.getByRole('columnheader',{name:'Receipts Before Refunds',exact:true})).toBeVisible();
  if(id==='staff-sales')await expect(page.getByRole('columnheader',{name:'Order Totals Before Refunds',exact:true})).toBeVisible();
  results.push({report:id,browser:'VERIFIED PASS'});
 }
 // Return to the authorized cashier before creating additional orders.
 await pos('/functions/v1/staff-pin-session','POST',{staffId:f.staff.CASHIER.id,pin:f.staff.CASHIER.pin});
 // New orders use the updated configuration; paid historical orders do not.
 const noCharges=await draft();
 const [disabledOrder]=await f.service(`/rest/v1/orders?id=eq.${noCharges}&select=total,subtotal,discount,tax,service_charge`);
 assert.equal(cents(disabledOrder.subtotal),990);assert.equal(cents(disabledOrder.discount),0);assert.equal(cents(disabledOrder.tax),0);assert.equal(cents(disabledOrder.service_charge),0);assert.equal(cents(disabledOrder.total),990);
 results.push({scenario:'New draft after disabled charges and archived promotion',verification:'VERIFIED PASS'});
 // Exercise the known rounding edge against a real order, payment and receipt.
 // This detects the unapplied migration; this test never installs it.
 const current=await f.rpc('get_branch_management',{p_branch_id:f.branch.id});
 await f.rpc('save_branch_configuration',{p_branch_id:f.branch.id,p_expected_revision:current.branch.revision,p_patch:{tax_enabled:true,tax_rate:10,service_charge_enabled:true,service_charge_rate:10,service_charge_order_types:['DINE_IN'],rounding_rule:'NONE'}});
 const [edgeProduct]=await f.service('/rest/v1/products','POST',{category_id:f.category.id,company_id:f.company.id,branch_id:f.branch.id,product_name:'Half-cent rounding regression',sell_price:0.05,cost_price:0,status:true,is_available:true});
 const edge=await draft(1,edgeProduct.id);await rpc('submit_pos_order',{p_order_id:edge,p_idempotency_key:crypto.randomUUID()});
 const [edgeOrder]=await f.service(`/rest/v1/orders?id=eq.${edge}&select=id,order_number,total,subtotal,discount,tax,service_charge,order_items(line_total,tax_amount,service_charge_amount)`);
 assert.equal(cents(edgeOrder.tax),1);assert.equal(cents(edgeOrder.service_charge),1);assert.equal(cents(edgeOrder.total),7);
 await rpc('complete_pos_payment',{p_order_id:edge,p_payment_method:'CASH',p_requested_amount:edgeOrder.total,p_idempotency_key:crypto.randomUUID(),p_provider_id:null,p_payment_reference:null,p_received_amount:edgeOrder.total});
 const edgeReceipt=(await f.rpc('get_pos_receipt',{p_order_id:edge})).receipt;assert.equal(cents(edgeReceipt.total),7);assert.equal(cents(edgeReceipt.paid_amount),7);
 const edgeReport=await f.rpc('get_pos_report_page_v1',{p_report_id:'daily-sales',p_date_from:date,p_date_to:date,p_search:edgeOrder.order_number,p_sort_key:null,p_sort_direction:'asc',p_limit:100,p_offset:0});
 assert.equal(sum(edgeReport.rows,'amount_paid'),7);
 const lineTotal=sum(edgeOrder.order_items,'line_total');
 const verification=lineTotal===7?'VERIFIED PASS':'VERIFIED FAIL';
 results.push({scenario:'Half-cent line/order/payment/receipt/report reconciliation',verification,lineTotalCents:lineTotal,orderPaymentReceiptReportCents:7});
 console.log(verification+': half-cent case: line '+(lineTotal/100).toFixed(2)+', order/payment/receipt/report 0.07');
 if(lineTotal!==7){console.error('VERIFIED FAIL: approved rounding migration is still unapplied; no migration was applied by this test.');process.exitCode=1;}

}catch(error){console.error('VERIFIED FAIL:',f.sanitize(error.message));results.push({setupOrBrowser:'VERIFIED FAIL',message:f.sanitize(error.message)});process.exitCode=1;}
finally{await browser?.close();await f.cleanup();await writeFile(out+'/reports.json',JSON.stringify({date,results,reports},null,2));}
