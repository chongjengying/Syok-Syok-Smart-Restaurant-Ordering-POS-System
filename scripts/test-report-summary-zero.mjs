import assert from 'node:assert/strict';
import { buildReportSummary } from '../src/features/reports/utils/reportSummary.js';

for (const reportId of ['product-sales', 'category-sales']) {
  const total = rows => buildReportSummary(reportId, rows).find(card => card.label === 'Net Sales').value;
  assert.equal(total([{ gross_sales: 100, net_sales: 0 }]), 0, 'A fully discounted sale must not show gross sales as net');
  assert.equal(total([{ gross_sales: 100, net_sales: 0 }, { gross_sales: 25 }]), 25, 'Fallback applies only to missing net amounts');
  assert.equal(total([{ gross_sales: 100, net_sales: 30 }, { gross_sales: 50, net_sales: -30 }]), 0, 'Offsetting net amounts must remain zero');
}
console.log('VERIFIED PASS: report net sales retain zero and negative values');
