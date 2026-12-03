import assert from 'node:assert/strict';
import {parseChargeRate,taxChargeExample} from '../src/utils/taxCharges.js';
import {validateSystemSettings} from '../src/utils/systemSettings.validation.js';
const config={tax_enabled:true,tax_rate:6,tax_mode:'EXCLUSIVE',service_charge_enabled:true,service_charge_rate:10,service_charge_order_types:['DINE_IN'],rounding_rule:'NONE'};
const cases=[
 ['100','0',config,{base:10000,tax:600,service:1000,total:11600}],
 ['85.50','0',config,{base:8550,tax:513,service:855,total:9918}],
 ['100','10',config,{base:9000,tax:540,service:900,total:10440}],
 ['100','10',{...config,tax_enabled:false},{base:9000,tax:0,service:900,total:9900}],
 ['100','10',{...config,service_charge_enabled:false},{base:9000,tax:540,service:0,total:9540}],
 ['100','10',{...config,tax_enabled:false,service_charge_enabled:false},{base:9000,tax:0,service:0,total:9000}],
 ['100','10',{...config,tax_mode:'INCLUSIVE'},{base:9000,tax:509,service:900,total:9900}],
 ['0','0',config,{base:0,tax:0,service:0,total:0}],
 ['100','100',config,{base:0,tax:0,service:0,total:0}],
 ['0.01','0',{...config,tax_rate:50,service_charge_rate:0},{base:1,tax:1,service:0,total:2}],
 ['100','0',{...config,tax_rate:'6.1250',service_charge_rate:'8.5'},{base:10000,tax:613,service:850,total:11463}],
 ['9999999999.99','0',config,{base:999999999999,tax:60000000000,service:100000000000,total:1159999999999}],
 ['85.50','0',{...config,rounding_rule:'0.05'},{base:8550,tax:513,service:855,rounding:2,total:9920}],
 ['85.50','0',{...config,rounding_rule:'0.10'},{base:8550,tax:513,service:855,rounding:2,total:9920}],
];
for(const [subtotal,discount,settings,expected] of cases){const actual=taxChargeExample(settings,subtotal,discount);for(const [key,value] of Object.entries(expected))assert.equal(actual[key],value,`${subtotal}/${discount}/${key}`);}
for(const invalid of ['',null,undefined,'NaN','Infinity','-1','101','6.12345','1e2','0x10','1000000'])assert.equal(parseChargeRate(invalid),null,String(invalid));
for(const valid of ['0','100','6.0001',' 8.5 '])assert.equal(parseChargeRate(valid),Number(valid));
assert.equal(taxChargeExample(config,'100','10','TAKEAWAY').service,0);
assert.throws(()=>taxChargeExample(config,'1','2'),/discount/);
for(const value of ['',null,'6.12345'])assert.ok(validateSystemSettings({taxRate:value,serviceChargeRate:10}).some(error=>error.includes('Tax rate')));
console.log('VERIFIED PASS: 14 single-item calculation cases, discount base, inclusive/exclusive tax, independent service charge, applicability, rounding, zero/large amounts and 4-decimal rate validation.');
