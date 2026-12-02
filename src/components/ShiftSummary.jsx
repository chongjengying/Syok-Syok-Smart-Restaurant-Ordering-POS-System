import { usePosMoney } from '../hooks/usePosMoney';
import { shiftDate, shiftDuration, shiftMoney as presentShiftMoney, shiftVariance as presentShiftVariance } from '../shared/shiftPresentation';

const movementLabels = { OPENING_FLOAT: 'Opening cash', CASH_SALE: 'Cash sale', CASH_REFUND: 'Cash refund', CASH_IN: 'Cash in', CASH_OUT: 'Cash out', CASH_ADJUSTMENT: 'Adjustment', NO_SALE_DRAWER_OPEN: 'Drawer opening', SHIFT_CLOSE: 'Shift close' };
export default function ShiftSummary({ summary }) {
  const { money } = usePosMoney();
  const shiftMoney = value => presentShiftMoney(value, money);
  const shiftVariance = value => presentShiftVariance(value, money);
  if (!summary) return null;
  const shift = summary.shift;
  const totals = [['Opening cash', summary.openingFloat], ['Cash sales', summary.cashSales], ['Cash in', summary.cashIn], ['Cash refunds', -summary.cashRefunds], ['Cash out', -summary.cashOut], ['Adjustments', summary.cashAdjustments], ['Expected cash', summary.expectedCash]];
  return <div className="space-y-5">
    <header className="border-b border-slate-200 pb-4"><div className="flex flex-wrap items-center gap-3"><h2 className="break-all text-lg font-bold">{shift.shift_number}</h2><span className="rounded bg-slate-100 px-2 py-1 text-xs font-bold">{shift.status.replaceAll('_', ' ')}</span></div>
      <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">{[['Shift owner', summary.staffName], ['Branch', summary.branchName], ['Terminal', summary.terminalName], ['Device', summary.deviceName || (shift.device_assignment_id ? 'Registered device' : 'Legacy record')], ['Opened', shiftDate(shift.opened_at)], ['Closed', shiftDate(shift.closed_at)], ['Duration', shiftDuration(shift.opened_at, shift.closed_at)]].map(([label, value]) => <div key={label}><dt className="text-xs text-slate-500">{label}</dt><dd className="break-words font-semibold">{value || '-'}</dd></div>)}</dl>
    </header>
    <div className="grid gap-6 md:grid-cols-2"><section><h3 className="font-bold">Cash Reconciliation</h3><dl className="mt-2 divide-y divide-slate-100">{totals.map(([label, value]) => <div key={label} className="flex justify-between gap-3 py-2 text-sm"><dt>{label}</dt><dd className="font-semibold">{shiftMoney(value)}</dd></div>)}<div className="flex justify-between gap-3 py-2 text-sm"><dt>Actual cash</dt><dd className="font-semibold">{summary.actualCash == null ? 'Pending close' : shiftMoney(summary.actualCash)}</dd></div></dl><p className={`border-t pt-3 font-bold ${Number(summary.variance) < 0 ? 'text-red-700' : 'text-emerald-700'}`}>{shiftVariance(summary.variance)}</p></section>
      <section><h3 className="font-bold">Payments</h3><dl className="mt-2 divide-y divide-slate-100">{Object.entries(summary.paymentBreakdown || {}).map(([method, amount]) => <div key={method} className="flex justify-between gap-3 py-2 text-sm"><dt>{method.replaceAll('_', ' ')}</dt><dd className="font-semibold">{shiftMoney(amount)}</dd></div>)}</dl><p className="mt-3 text-sm font-bold">Total sales: {shiftMoney(summary.totalSales)}</p><p className="mt-2 text-sm text-slate-600">Sales: {summary.salesCount || 0} · Refunds: {summary.refundCount || 0}</p></section>
    </div>
    <section><h3 className="font-bold">Cash Movements</h3><div className="mt-2 divide-y divide-slate-100">{(summary.movements || []).map(item => <div key={item.id} className="flex flex-wrap items-start justify-between gap-2 py-3 text-sm"><div><strong>{movementLabels[item.type] || item.type}</strong><p className="break-words text-xs text-slate-500">{item.reason} · {shiftDate(item.createdAt)}</p></div><span className={`shrink-0 font-semibold ${Number(item.balanceImpact) < 0 ? 'text-red-700' : 'text-slate-700'}`}>{shiftMoney(item.balanceImpact)}</span></div>)}{!summary.movements?.length && <p className="py-4 text-sm text-slate-500">No cash movements.</p>}</div></section>
  </div>;
}
