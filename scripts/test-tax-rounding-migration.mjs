import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const migration = readFileSync(new URL('../supabase/migrations/20261203001000_align_item_charge_rounding.sql',import.meta.url),'utf8');
const replacements = migration.match(/'line_total=[^\n]+'/g);
assert.equal(replacements?.length,2,'The patch must contain one exact old/new expression pair');
const sqlString = value => value.slice(1,-1).replaceAll("''", "'");
const before = sqlString(replacements[0]), after = sqlString(replacements[1]);
assert.notEqual(before,after);
assert.match(after,/then round\(/);
assert.match(after,/\+round\(greatest\(line_subtotal-discount_amount,0\)\*service_charge_rate\/100,2\)/);
const values = [
  "('half_cent',0.05::numeric,0::numeric,10::numeric,10::numeric,'EXCLUSIVE')",
  "('discounted',100,10,6,10,'EXCLUSIVE')",
  "('inclusive',100,10,6,10,'INCLUSIVE')",
  "('zero',100,100,6,10,'EXCLUSIVE')",
  "('decimal',85.50,0,6.125,8.5,'EXCLUSIVE')",
  "('no_charges',100,10,0,0,'EXCLUSIVE')",
  "('tax_only',100,10,6,0,'EXCLUSIVE')",
  "('service_only',100,10,0,10,'EXCLUSIVE')",
];
// Read-only evaluation of the exact replacement expression against PostgreSQL
// numeric arithmetic. No migration or schema change is executed by this test.
const query = `with examples(label,line_subtotal,discount_amount,tax_rate,service_charge_rate,tax_mode_snapshot) as (values ${values.join(',')}), checked as (
 select *,${after.replace(/^line_total=/,'')} corrected_total,
 round(case when tax_mode_snapshot='INCLUSIVE' then greatest(line_subtotal-discount_amount,0)*tax_rate/(100+tax_rate) else greatest(line_subtotal-discount_amount,0)*tax_rate/100 end,2) tax_amount,
 round(greatest(line_subtotal-discount_amount,0)*service_charge_rate/100,2) service_amount from examples
) select label||'|'||corrected_total||'|'||(greatest(line_subtotal-discount_amount,0)+case when tax_mode_snapshot='EXCLUSIVE' then tax_amount else 0 end+service_amount) from checked order by label;`;
const output = execFileSync('docker',['exec','-i','supabase_db_Pos_Order','psql','-X','-A','-t','-v','ON_ERROR_STOP=1','-U','postgres','-d','postgres'],{input:'begin read only;\n'+query+'\nrollback;',encoding:'utf8'});
const rows = output.trim().split('\n').filter(row=>row.includes('|'));
assert.equal(rows.length,values.length);
for(const row of rows){const [label,line,total]=row.split('|');assert.equal(Number(line),Number(total),label);}
assert.ok(rows.some(row=>row==='half_cent|0.07|0.07'));
const quote = value => "'"+value.replaceAll("'","''")+"'";
const check = execFileSync('docker',['exec','-i','supabase_db_Pos_Order','psql','-X','-A','-t','-v','ON_ERROR_STOP=1','-U','postgres','-d','postgres'],{input:`begin read only; select (position(${quote(before)} in pg_get_functiondef('public.apply_order_financial_configuration()'::regprocedure))>0)::text||'|'||(position(${quote(after)} in pg_get_functiondef('public.apply_order_financial_configuration()'::regprocedure))>0)::text; rollback;`,encoding:'utf8'});
assert.ok(check.split('\n').some(row=>['true|false','false|true'].includes(row)), 'The local function must contain exactly the expected original or corrected expression');
console.log('VERIFIED PASS: migration replacement matches the local function and 8 PostgreSQL numeric cases reconcile line totals with rounded charge components. Read-only checks only; migration NOT VERIFIED as applied.');
