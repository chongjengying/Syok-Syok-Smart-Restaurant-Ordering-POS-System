import assert from 'node:assert/strict';
import { createPosAuditFixture } from './pos-audit-fixture-local.mjs';
const f=await createPosAuditFixture();let foreign;
try {
 const group=await f.rpc('save_admin_modifier',{p_product_id:f.product.id,p_group_id:null,p_payload:{name:'Size',selection_type:'SINGLE',is_required:true,min_selection:1,max_selection:1,options:[{name:'Large',price_adjustment:2.5,is_available:true}]}});
 assert.equal(group.options[0].price_adjustment,2.5);
 await f.admin('/rest/v1/rpc/save_admin_modifier','POST',{p_product_id:f.product.id,p_group_id:group.id,p_expected_updated_at:group.updated_at,p_payload:{...group,max_selection:0}},[400]);
 const auth=await f.request('/auth/v1/signup',{token:f.local.ANON_KEY,method:'POST',body:{}});f.secrets.push(auth.access_token,auth.refresh_token);
 const device=crypto.randomUUID()+crypto.randomUUID();const activated=await f.request('/rest/v1/rpc/activate_terminal_with_code',{token:auth.access_token,method:'POST',body:{p_code:f.activation.code,p_device_identifier:device,p_device_name:'Catalogue integration'}});f.secrets.push(activated.terminalCredential);
 const pos=(path,method='GET',body,expected)=>f.request(path,{token:auth.access_token,proof:activated.terminalCredential,method,body,expected});const rpc=(name,body,expected)=>pos('/rest/v1/rpc/'+name,'POST',body,expected);
 await rpc('resolve_authenticated_terminal',{p_device_identifier:device});await pos('/functions/v1/staff-pin-session','POST',{staffId:f.staff.CASHIER.id,pin:f.staff.CASHIER.temporaryPin});await rpc('set_authenticated_terminal_staff_pin',{p_staff_id:f.staff.CASHIER.id,p_pin:f.staff.CASHIER.pin});await pos('/functions/v1/staff-pin-session','POST',{staffId:f.staff.CASHIER.id,pin:f.staff.CASHIER.pin});await rpc('open_cashier_shift',{p_opening_float:0});
 const body=options=>({items:[{productId:f.product.id,quantity:3,optionIds:options,serviceMode:'TAKEAWAY'}],paymentMethod:'CASH',diningMode:'takeaway',idempotencyKey:crypto.randomUUID()});
 await pos('/functions/v1/orders','POST',body([]),[400,422]);
 const payload={name:'Buy two get one',promotion_type:'BUY_X_GET_Y',discount_value:0,status:'ACTIVE',branch_id:f.branch.id,minimum_spend:0,minimum_quantity:0,days_of_week:[]};
 const targets=[{target_type:'BUY_PRODUCT',product_id:f.product.id,required_quantity:2},{target_type:'GET_PRODUCT',product_id:f.product.id,required_quantity:1}];
 const promo=await f.rpc('save_admin_promotion',{p_id:null,p_payload:payload,p_targets:targets});
 const order=(await pos('/functions/v1/orders','POST',body([group.options[0].id]))).data;
 assert.equal(Number(order.subtotal),67.5);assert.equal(Number(order.discount),22.5);
 await rpc('complete_pos_payment',{p_order_id:order.id,p_payment_method:'CASH',p_requested_amount:order.total,p_idempotency_key:crypto.randomUUID(),p_provider_id:null,p_payment_reference:null,p_received_amount:order.total});
 await f.rpc('archive_promotion_admin',{p_promotion_id:promo.id});
 const [stored]=await f.service(`/rest/v1/promotions?id=eq.${promo.id}&select=status`);assert.ok(['ARCHIVED','DISABLED'].includes(stored.status));
 const [after]=await f.service(`/rest/v1/orders?id=eq.${order.id}&select=total,discount`);assert.equal(Number(after.discount),22.5);assert.equal(Number(after.total),Number(order.total));
 await f.rpc('save_admin_modifier',{p_product_id:f.product.id,p_group_id:group.id,p_expected_updated_at:group.updated_at,p_payload:{...group,is_required:false,min_selection:0,options:group.options.map(o=>({...o,is_available:false}))}});
 const snapshots=await f.service(`/rest/v1/order_item_options?order_item_id=in.(${(await f.service(`/rest/v1/order_items?order_id=eq.${order.id}&select=id`)).map(x=>x.id).join(',')})&select=option_name,price_adjustment`);assert.equal(snapshots[0].option_name,'Large');assert.equal(Number(snapshots[0].price_adjustment),2.5);
 await rpc('save_admin_modifier',{p_product_id:f.product.id,p_group_id:null,p_payload:{name:'Forbidden'}},[400,403]);await rpc('save_admin_promotion',{p_id:null,p_payload:payload,p_targets:targets},[400,403]);
 foreign=await createPosAuditFixture();await foreign.admin('/rest/v1/rpc/save_admin_modifier','POST',{p_product_id:f.product.id,p_group_id:null,p_payload:{name:'Foreign'}},[400,403]);await foreign.admin('/rest/v1/rpc/save_admin_promotion','POST',{p_id:null,p_payload:{...payload,branch_id:foreign.branch.id},p_targets:targets},[400,403]);
 console.log('VERIFIED PASS: modifier validation, real POS selection/pricing, buy-two-get-one total, paid history after archive/disable, cashier and tenant denial');
}catch(e){console.error('VERIFIED FAIL:',f.sanitize(e.message));process.exitCode=1;}finally{if(foreign)await foreign.cleanup();await f.cleanup();}
