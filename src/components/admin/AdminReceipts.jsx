import { useEffect, useState } from 'react';
import { Eye, Printer, Search, X } from 'lucide-react';
import { fetchAdminReceipts, fetchPosReceipt, requestReceiptPrint } from '../../repositories/admin.repository';
import { printReceipt } from '../../utils/printReceipt';
import { formatMoney } from '../../services/money.service';
import ThermalReceipt from '../ThermalReceipt';
import { getRestaurantLogoUrl } from '../../repositories/systemSettings.repository';

const money = (value, currency = 'MYR') => formatMoney(value, currency, 2, currency === 'MYR' ? 'RM' : currency);
const statusClass = { PAID: 'bg-emerald-50 text-emerald-700', PARTIALLY_REFUNDED: 'bg-amber-50 text-amber-700', FULLY_REFUNDED: 'bg-orange-50 text-orange-700', VOIDED: 'bg-red-50 text-red-700' };

function Snapshot({ receipt, onClose, canReprint }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [printed, setPrinted] = useState(Number(receipt.printCount ?? receipt.reprintCount) > 0);
  const [reprints, setReprints] = useState(receipt.reprintCount);
  const financial = receipt.financial || {};
  const items = Array.isArray(receipt.items) ? receipt.items : [];
  const payments = Array.isArray(receipt.payments) ? receipt.payments : [];
  const restaurant = receipt.restaurantSnapshot || receipt.restaurant || {};
  const settings = { restaurantInfo: restaurant.restaurant_info || restaurant, receiptConfig: restaurant.receipt_config, timezone: restaurant.timezone, logoUrl: getRestaurantLogoUrl(restaurant.logo_path || '') };
  const order = {
    ...financial, items, orderNumber: receipt.orderNumber, issuedAt: receipt.issuedAt, paymentStatus: 'PAID',
    table: receipt.tableSnapshot?.number ? { tableNumber: receipt.tableSnapshot.number } : null,
    staffName: receipt.cashier?.name,
    payments: payments.map((payment) => ({
      ...payment, status: 'PAID', paymentMethod: payment.method,
      receivedAmount: payment.cashReceived, changeAmount: payment.changeGiven,
    })),
  };
  const print = async () => {
    if (reason.trim().length < 3) return setError('A reason of at least 3 characters is required for every admin print.');
    setBusy(true); setError('');
    const result = await requestReceiptPrint(receipt.id, null, printed ? reason.trim() : null);
    setBusy(false);
    if (result.error) return setError(result.error.message);
    setPrinted(true);
    setReprints(result.data?.receipt?.reprint_count ?? reprints);
    printReceipt(document.getElementById('admin-receipt-preview'), { paperWidth: settings.receiptConfig?.paperSize });
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
      <div className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b p-4">
          <div className="min-w-0">
            <h2 className="break-words text-lg font-black">{receipt.receiptNumber}</h2>
            <p className="text-xs text-slate-500">Reprints {reprints}</p>
          </div>
          <button onClick={onClose} aria-label="Close receipt" className="grid h-11 w-11 shrink-0 place-items-center rounded-lg hover:bg-slate-100"><X size={18} /></button>
        </div>
        <div className="bg-slate-50 p-4">
          <ThermalReceipt
            id="admin-receipt-preview"
            order={order}
            settings={settings}
            receiptNumber={receipt.receiptNumber}
            receiptStatus={receipt.receiptStatus}
            branchName={receipt.branchName}
            terminalName={receipt.terminalName || receipt.terminalCode}
          />
        </div>
        {canReprint && <div className="border-t p-4">
          <label className="block text-sm font-semibold">
            Reprint reason
            <input value={reason} onChange={e => setReason(e.target.value)} placeholder="e.g. Customer requested another copy" className="mt-1 w-full rounded-xl border p-3" />
          </label>
          {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
          <button disabled={busy} onClick={print} className="mt-3 flex min-h-11 items-center gap-2 rounded-xl bg-slate-950 px-4 text-sm font-bold text-white"><Printer size={16} />{busy ? 'Queueing...' : 'Print / Reprint receipt'}</button>
        </div>}
      </div>
    </div>
  );
}

export default function AdminReceipts({ canReprint = false }) {
  const [filters, setFilters] = useState({ search: '', dateFrom: '', dateTo: '', paymentMethod: '', page: 1 });
  const [rows, setRows] = useState([]); const [total, setTotal] = useState(0); const [selected, setSelected] = useState(null); const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  const update = (key, value) => setFilters(current => ({ ...current, [key]: value, ...(key === 'page' ? {} : { page: 1 }) }));
  useEffect(() => { let cancelled = false; const timer = setTimeout(async () => { setLoading(true); const result = await fetchAdminReceipts(filters); if (cancelled) return; setRows(Array.isArray(result.data) ? result.data : []); setTotal(Number(result.data?.[0]?.total_count || 0)); setError(result.error?.message || ''); setLoading(false); }, 180); return () => { cancelled = true; clearTimeout(timer); }; }, [filters]);
  const view = async row => { const result = await fetchPosReceipt(row.order_id); if (result.error) return setError(result.error.message); const data = result.data?.receipt || result.data; setSelected({ ...row, ...Object.fromEntries(Object.entries(data || {}).map(([key, value]) => [key.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase()), value])) }); };
  const page = Number(filters.page || 1);
  return <section className="space-y-5"><div><h1 className="text-2xl font-black">Receipt Management</h1><p className="text-sm text-gray-500">Immutable transaction snapshots, receipt history, and controlled reprints.</p></div><div className="flex flex-wrap gap-2 rounded-2xl border bg-white p-3"><div className="relative min-w-64 flex-1"><Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" /><input aria-label="Search receipts" value={filters.search} onChange={e => update('search', e.target.value)} placeholder="Receipt, order, branch, terminal, cashier" className="w-full rounded-xl border py-2.5 pl-10 pr-3" /></div><select aria-label="Payment method" value={filters.paymentMethod} onChange={e => update('paymentMethod', e.target.value)} className="rounded-xl border bg-white px-3"><option value="">All payments</option><option>CASH</option><option>CARD</option><option>QR</option><option>EWALLET</option></select><input aria-label="From date" type="date" value={filters.dateFrom} onChange={e => update('dateFrom', e.target.value)} className="rounded-xl border px-3" /><input aria-label="To date" type="date" value={filters.dateTo} onChange={e => update('dateTo', e.target.value)} className="rounded-xl border px-3" /></div>{error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}{loading ? <p>Loading receipts...</p> : rows.length === 0 ? <p className="rounded-2xl bg-white p-8 text-center text-gray-400">No receipts found.</p> : <div className="overflow-x-auto rounded-2xl bg-white"><table className="w-full text-sm"><thead className="bg-gray-100 text-left text-xs uppercase text-gray-500"><tr><th className="p-3">Receipt</th><th className="p-3">Sale</th><th className="p-3">Branch / Terminal</th><th className="p-3">Cashier</th><th className="p-3">Status</th><th className="p-3 text-right">Total</th><th className="p-3">Actions</th></tr></thead><tbody>{rows.map(row => <tr key={row.id} className="border-t"><td className="p-3"><strong>{row.receipt_number}</strong><span className="block text-xs text-gray-400">{new Date(row.issued_at).toLocaleString()}</span></td><td className="p-3">{row.order_number}</td><td className="p-3">{row.branch_name}<span className="block text-xs text-gray-400">{row.terminal_name || row.terminal_code || '-'}</span></td><td className="p-3">{row.cashier?.name || '-'}</td><td className="p-3"><span className={`rounded-lg px-2 py-1 text-xs font-bold ${statusClass[row.receipt_status] || 'bg-slate-100 text-slate-600'}`}>{row.receipt_status}</span></td><td className="p-3 text-right font-black">{money(row.financial?.total, row.financial?.currencyCode)}</td><td className="p-3"><button onClick={() => void view(row)} className="flex items-center gap-1 rounded-lg border px-3 py-2 text-xs font-bold"><Eye size={14} />View</button></td></tr>)}</tbody></table><div className="flex items-center justify-between border-t p-3 text-xs"><span>{total} receipts</span><div className="flex items-center gap-2"><button disabled={page <= 1} onClick={() => update('page', page - 1)} className="rounded border px-3 py-1 disabled:opacity-40">Previous</button><span>Page {page}</span><button disabled={page * 25 >= total} onClick={() => update('page', page + 1)} className="rounded border px-3 py-1 disabled:opacity-40">Next</button></div></div></div>}{selected && <Snapshot receipt={selected} onClose={() => setSelected(null)} canReprint={canReprint} />}</section>;
}
