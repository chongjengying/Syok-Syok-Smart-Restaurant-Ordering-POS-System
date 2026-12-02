import { usePosMoney } from '../hooks/usePosMoney';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Banknote, Building2, CalendarDays, Clock3, CreditCard, Info, Laptop, LockKeyhole, Monitor, RefreshCw, ScanLine, UserRound, Wallet, X } from 'lucide-react';
import { closeCashierShift, getCashierShiftSummary, getCurrentCashierShift, openCashierShift, recordCashMovement } from '../services/organization.service';
import ShiftSummary from './ShiftSummary';
import CashShiftManagement from './admin/CashShiftManagement';
import { shiftDuration, shiftError, shiftMoney as presentShiftMoney, shiftVariance as presentShiftVariance } from '../shared/shiftPresentation';

const inputClass = 'mt-1 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-100';
const cardClass = 'rounded-[20px] border border-slate-200/80 bg-white p-4 shadow-[0_12px_36px_rgba(15,23,42,0.035)] sm:p-5';
const movementLabels = { OPENING_FLOAT: 'Opening cash', CASH_SALE: 'Cash sale', CASH_REFUND: 'Cash refund', CASH_IN: 'Cash in', CASH_OUT: 'Cash out', CASH_ADJUSTMENT: 'Adjustment', NO_SALE_DRAWER_OPEN: 'Drawer opening', SHIFT_CLOSE: 'Shift close' };
const paymentIcons = { CASH: Banknote, CARD: CreditCard, QR: ScanLine, EWALLET: Wallet };
const paymentLabels = { CASH: 'Cash', CARD: 'Card', QR: 'QR', EWALLET: 'E-Wallet' };
const paymentOrder = { CASH: 0, CARD: 1, QR: 2, EWALLET: 3 };
function shiftTimestamp(value, timeZone) {
  if (!value) return { date: '—', time: '', label: '—' };
  const instant = new Date(value);
  if (!Number.isFinite(instant.getTime())) return { date: '—', time: '', label: '—' };
  const format = zone => {
    const options = zone ? { timeZone: zone } : {};
    const date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', ...options }).format(instant);
    const time = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true, ...options }).format(instant);
    return { date, time, label: date + ' · ' + time };
  };
  try { return format(timeZone); } catch { return format(); }
}

function Detail({ icon: Icon, label, value, detail, accent = 'blue', wrap = false }) {
  return <div className="flex min-w-0 items-center gap-3 rounded-xl bg-slate-50/80 p-3">
    <span className={'flex h-10 w-10 shrink-0 items-center justify-center rounded-full ' + (accent === 'amber' ? 'bg-amber-100 text-amber-600' : 'bg-blue-50 text-blue-600')}><Icon size={19} /></span>
    <div className="min-w-0"><dt className="text-[11px] text-slate-500">{label}</dt><dd className={(wrap ? 'line-clamp-2 break-words ' : 'truncate ') + 'text-sm font-bold text-slate-900'} title={value || ''}>{value || '—'}</dd>{detail && <p className="truncate text-[11px] text-slate-500">{detail}</p>}</div>
  </div>;
}

export default function CashShiftScreen({ onBack, canMoveCash = false, canOpen = false, canClose = false, canOpenDrawer = false, staffName = '', terminalId = '', terminalContext = null }) {
  const { money, currencyLabel } = usePosMoney();
  const shiftMoney = value => presentShiftMoney(value, money);
  const shiftVariance = value => presentShiftVariance(value, money);
  const signedMoney = value => Number(value) < 0 ? '−' + shiftMoney(Math.abs(Number(value))) : shiftMoney(value);
  const [shift, setShift] = useState(null), [summary, setSummary] = useState(null), [closedSummary, setClosedSummary] = useState(null);
  const [opening, setOpening] = useState(''), [actual, setActual] = useState('');
  const [movement, setMovement] = useState({ type: canMoveCash ? 'CASH_IN' : 'NO_SALE_DRAWER_OPEN', amount: '', reason: '' });
  const [busy, setBusy] = useState(false), [loading, setLoading] = useState(true), [error, setError] = useState(''), [notice, setNotice] = useState(''), [tab, setTab] = useState('current');
  const [showAllMovements, setShowAllMovements] = useState(false), [showMovementForm, setShowMovementForm] = useState(false), [showCloseForm, setShowCloseForm] = useState(true), [showTerminalInfo, setShowTerminalInfo] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const pending = useRef(false), sequence = useRef(0), movementRequest = useRef(null);
  const terminalDialog = useRef(null), terminalInfoTrigger = useRef(null);
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 60000); return () => window.clearInterval(timer); }, []);
  useEffect(() => {
    if (!showTerminalInfo) return undefined;
    const previous = terminalInfoTrigger.current || document.activeElement;
    const closeButton = terminalDialog.current?.querySelector('button');
    closeButton?.focus();
    const handleKey = event => {
      if (event.key === 'Escape') { event.preventDefault(); setShowTerminalInfo(false); }
      if (event.key === 'Tab') { event.preventDefault(); closeButton?.focus(); }
    };
    window.addEventListener('keydown', handleKey);
    return () => { window.removeEventListener('keydown', handleKey); previous?.focus(); };
  }, [showTerminalInfo]);
  const load = useCallback(async () => {
    const ticket = ++sequence.current; setLoading(true); setError('');
    try {
      const current = await getCurrentCashierShift();
      if (current.error) throw current.error;
      const next = current.data?.id ? current.data : null;
      const detail = next ? await getCashierShiftSummary(next.id) : { data: null };
      if (detail.error) throw detail.error;
      if (ticket === sequence.current) { setShift(next); setSummary(detail.data); }
    } catch (cause) { if (ticket === sequence.current) { setSummary(null); setError(shiftError(cause)); } }
    finally { if (ticket === sequence.current) setLoading(false); }
  }, []);
  const invalidate = useCallback(() => { sequence.current++; }, []);
  useEffect(() => { void load(); const refresh = () => void load(); window.addEventListener('focus', refresh); return () => { invalidate(); window.removeEventListener('focus', refresh); }; }, [load, invalidate]);
  const run = async (operation, after) => {
    if (pending.current) return;
    pending.current = true; setBusy(true); setError(''); setNotice('');
    try { const result = await operation(); if (result.error) throw result.error; await after?.(result.data); await load(); }
    catch (cause) { setError(shiftError(cause)); }
    finally { pending.current = false; setBusy(false); }
  };
  const record = () => {
    const payload = { ...movement, amount: movement.type === 'NO_SALE_DRAWER_OPEN' ? 0 : Number(movement.amount) };
    const fingerprint = JSON.stringify([shift.id, payload]);
    if (movementRequest.current?.fingerprint !== fingerprint) movementRequest.current = { fingerprint, key: crypto.randomUUID() };
    return run(() => recordCashMovement(shift.id, payload.type, payload.amount, payload.reason, movementRequest.current.key), () => { movementRequest.current = null; setMovement({ ...movement, amount: '', reason: '' }); setShowMovementForm(false); });
  };
  const close = () => run(() => closeCashierShift(shift.id, Number(actual)), async data => {
    setShift(null); setSummary(null); setActual('');
    const result = await getCashierShiftSummary(data.id);
    if (result.error) { setClosedSummary(null); setNotice('Shift closed successfully, but the final summary could not be loaded. Open Shift History to review it.'); return; }
    setClosedSummary(result.data);
  });
  const currentShift = summary?.shift || shift;
  const openedAt = shiftTimestamp(currentShift?.opened_at, summary?.branchTimezone);
  const paymentRows = Object.entries(summary?.paymentBreakdown || {}).sort(([a], [b]) => (paymentOrder[a] ?? 99) - (paymentOrder[b] ?? 99));
  const movements = summary?.movements || [];
  const visibleMovements = showAllMovements ? movements : movements.slice(0, 3);
  const totals = [
    ['Opening cash', summary?.openingFloat],
    ['Cash sales', summary?.cashSales],
    ['Cash in', summary?.cashIn],
    ['Cash refunds', -(summary?.cashRefunds || 0)],
    ['Cash out', -(summary?.cashOut || 0)],
    ['Adjustments', summary?.cashAdjustments],
  ];
  return <section className="h-full overflow-y-auto bg-[#f3f5f7] p-3 text-slate-900 sm:p-5 lg:p-6">
    <div className="mx-auto max-w-[1480px] space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={onBack} className="flex min-h-10 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-slate-600 hover:bg-white hover:text-slate-900"><ArrowLeft size={16} />Back to POS</button>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setTab(tab === 'history' ? 'current' : 'history')} className="min-h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 hover:border-slate-300 hover:text-slate-900">{tab === 'history' ? 'Current Shift' : 'Shift History'}</button>
          <button type="button" onClick={() => void load()} disabled={busy || loading} title="Refresh shift" aria-label="Refresh shift" className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:border-slate-300 disabled:opacity-50"><RefreshCw size={17} /></button>
          <button type="button" onClick={event => { terminalInfoTrigger.current = event.currentTarget; setShowTerminalInfo(true); }} className="flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 hover:border-slate-300"><Info size={15} />Terminal Info</button>
        </div>
      </header>

      {tab === 'history' ? <div className={cardClass}><CashShiftManagement terminalFilterId={terminalId} /></div> : <>
        {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {notice && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">{notice}</p>}
        {loading ? <div role="status" className={cardClass + ' py-12 text-center text-sm text-slate-500'}>Loading shift...</div> : error && !summary ? null : !shift ? <>
          {closedSummary && <div className={cardClass}><h2 className="mb-5 text-xl font-bold">Shift closed</h2><ShiftSummary summary={closedSummary} /></div>}
          <div className={cardClass + ' mx-auto max-w-xl'}>
            <div className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-full bg-amber-100 text-amber-700"><LockKeyhole size={21} /></span><div><h1 className="text-xl font-bold">No open shift</h1><p className="text-sm text-slate-500">Open a register shift to begin taking orders.</p></div></div>
            {canOpen ? <form onSubmit={e => { e.preventDefault(); void run(() => openCashierShift(Number(opening)), () => { setOpening(''); setClosedSummary(null); }); }} className="mt-6 space-y-4">
              <p className="text-sm text-slate-600">Signed in as <strong>{staffName || 'Staff'}</strong></p>
              <label className="block text-sm font-semibold">Opening cash ({currencyLabel})<input required min="0" max="100000" step="0.01" type="number" inputMode="decimal" value={opening} onChange={e => setOpening(e.target.value)} placeholder="0.00" className={inputClass} /></label>
              <button type="submit" disabled={busy} className="min-h-12 w-full rounded-xl bg-[#ffca28] px-5 text-sm font-bold text-slate-950 hover:bg-[#ffd74d] disabled:opacity-50">{busy ? 'Opening...' : 'Open Shift'}</button>
            </form> : <p className="mt-5 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">Your role cannot open shifts. Ask an authorised manager to open this register.</p>}
          </div>
        </> : summary && <>
          <section className={cardClass} aria-labelledby="current-shift-title">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><div className="flex flex-wrap items-center gap-3"><h1 id="current-shift-title" className="text-2xl font-bold tracking-tight">Current Shift</h1><span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold uppercase tracking-wide text-emerald-700">● {currentShift.status}</span></div><p className="mt-1 break-all text-xs text-slate-500">{currentShift.shift_number}</p></div>
              {summary.staffName && staffName && summary.staffName !== staffName && <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">Signed in as <strong>{staffName}</strong></p>}
            </div>
            <dl className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
              <Detail icon={UserRound} label="Shift owner" value={summary.staffName} accent="amber" />
              <Detail icon={Building2} label="Branch" value={summary.branchName || terminalContext?.branchName} />
              <Detail icon={Monitor} label="Terminal" value={summary.terminalName || terminalContext?.terminalName || terminalContext?.terminalCode} />
              <Detail icon={Laptop} label="Device" value={summary.deviceName || (currentShift.device_assignment_id ? 'Registered device' : 'Not recorded')} wrap />
              <Detail icon={CalendarDays} label="Opened" value={openedAt.date} detail={openedAt.time} />
              <Detail icon={Clock3} label="Duration" value={shiftDuration(currentShift.opened_at, null, now)} />
            </dl>
          </section>

          <div className="grid gap-4 xl:grid-cols-2">
            <section className={cardClass} aria-labelledby="cash-reconciliation-title">
              <div className="flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-700"><Banknote size={18}/></span><div><h2 id="cash-reconciliation-title" className="text-base font-bold">Cash Reconciliation</h2><p className="text-xs text-slate-500">Track cash transactions for this shift.</p></div></div>
              <dl className="mt-4 overflow-hidden rounded-xl border border-slate-100 bg-slate-50/60 px-4">
                {totals.map(([label, value]) => <div key={label} className="flex justify-between gap-3 border-b border-slate-200/70 py-2.5 text-sm"><dt className="text-slate-600">{label}</dt><dd className="font-semibold tabular-nums">{signedMoney(value)}</dd></div>)}
                <div className="flex justify-between gap-3 py-3 text-sm font-bold"><dt>Expected cash</dt><dd className="tabular-nums">{shiftMoney(summary.expectedCash)}</dd></div>
              </dl>
              <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800"><span>Actual cash</span><span>{summary.actualCash == null ? 'Pending close' : shiftMoney(summary.actualCash)}</span></div>
              {summary.actualCash != null && <p className="mt-3 text-sm font-bold text-slate-700">{shiftVariance(summary.variance)}</p>}
            </section>

            <section className={cardClass} aria-labelledby="shift-payments-title">
              <div className="flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-700"><CreditCard size={18}/></span><div><h2 id="shift-payments-title" className="text-base font-bold">Payments</h2><p className="text-xs text-slate-500">Sales recorded by payment method.</p></div></div>
              <div className="mt-4 rounded-xl bg-slate-50 px-4 py-3"><p className="text-xs font-semibold text-slate-600">Gross sales</p><p className="mt-0.5 text-2xl font-bold tabular-nums">{shiftMoney(summary.totalSales)}</p><p className="mt-0.5 text-xs text-slate-500">Sales: {summary.salesCount || 0} · Refunds: {summary.refundCount || 0}</p></div>
              <dl className="mt-2 divide-y divide-slate-100">
                {paymentRows.map(([method, amount]) => { const Icon = paymentIcons[method] || Wallet; const count = summary.paymentCounts?.[method]; return <div key={method} className="flex items-center justify-between gap-3 px-1 py-2.5 text-sm"><dt className="flex min-w-0 items-center gap-3"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600"><Icon size={17}/></span><span className="truncate font-semibold">{paymentLabels[method] || method.replaceAll('_', ' ')}</span></dt><dd className="shrink-0 text-right font-bold tabular-nums">{shiftMoney(amount)}{count != null && <span className="block text-[11px] font-normal text-slate-500">{count} {Number(count) === 1 ? 'payment' : 'payments'}</span>}</dd></div>; })}
                {!paymentRows.length && <div className="py-6 text-center text-sm text-slate-500">No payments recorded in this shift yet.</div>}
              </dl>
            </section>
          </div>

          <div className={'grid gap-4 ' + (canClose ? 'xl:grid-cols-[minmax(0,1.15fr)_minmax(340px,0.85fr)]' : '')}>
            <section className={cardClass} aria-labelledby="cash-movements-title">
              <div className="flex flex-wrap items-start justify-between gap-3"><div className="flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-700"><Clock3 size={18}/></span><div><h2 id="cash-movements-title" className="text-base font-bold">Cash Movements</h2><p className="text-xs text-slate-500">Cash in, cash out and adjustments for this shift.</p></div></div>{movements.length > 3 && <button type="button" onClick={() => setShowAllMovements(value => !value)} className="flex min-h-9 items-center gap-1 rounded-lg bg-slate-50 px-3 text-xs font-semibold text-slate-600">{showAllMovements ? 'Show less' : 'View all'}<ArrowRight size={14}/></button>}</div>
              <div className="mt-4 divide-y divide-slate-100">
                {visibleMovements.map(item => <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"><div className="flex min-w-0 items-center gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600"><Banknote size={17}/></span><div className="min-w-0"><strong className="block truncate">{movementLabels[item.type] || item.type.replaceAll('_', ' ')}</strong><p className="break-words text-xs text-slate-500">{item.reason ? item.reason + ' · ' : ''}{shiftTimestamp(item.createdAt, summary.branchTimezone).label}</p></div></div><span className={'shrink-0 font-bold tabular-nums ' + (Number(item.balanceImpact) < 0 ? 'text-red-600' : 'text-emerald-700')}>{Number(item.balanceImpact) > 0 ? '+' : ''}{signedMoney(item.balanceImpact)}</span></div>)}
                {!movements.length && <p className="py-6 text-center text-sm text-slate-500">No cash movements recorded.</p>}
              </div>
              {(canMoveCash || canOpenDrawer) && <div className="mt-3 border-t border-slate-100 pt-4">
                {!showMovementForm ? <button type="button" onClick={() => setShowMovementForm(true)} className="min-h-10 rounded-xl border border-slate-200 px-4 text-sm font-bold text-slate-700 hover:border-amber-400">{canMoveCash ? 'Record cash movement' : 'Open cash drawer'}</button> : <form onSubmit={e => { e.preventDefault(); void record(); }} className="grid gap-3 sm:grid-cols-2">
                  <label className="text-sm font-semibold">Movement<select value={movement.type} onChange={e => setMovement({ ...movement, type: e.target.value })} className={inputClass}>{canMoveCash && <><option value="CASH_IN">Cash in</option><option value="CASH_OUT">Cash out</option><option value="CASH_ADJUSTMENT">Cash adjustment</option></>}{canOpenDrawer && <option value="NO_SALE_DRAWER_OPEN">Drawer opening</option>}</select></label>
                  <label className="text-sm font-semibold">Amount ({currencyLabel})<input required disabled={movement.type === 'NO_SALE_DRAWER_OPEN'} min="0.01" max="1000000" step="0.01" type="number" inputMode="decimal" value={movement.type === 'NO_SALE_DRAWER_OPEN' ? '0' : movement.amount} onChange={e => setMovement({ ...movement, amount: e.target.value })} className={inputClass} /></label>
                  <label className="text-sm font-semibold sm:col-span-2">Reason<input required maxLength="500" value={movement.reason} onChange={e => setMovement({ ...movement, reason: e.target.value })} className={inputClass} /></label>
                  <div className="flex gap-2 sm:col-span-2"><button type="button" disabled={busy} onClick={() => { setShowMovementForm(false); setMovement({ ...movement, amount: '', reason: '' }); }} className="min-h-11 flex-1 rounded-xl bg-slate-100 px-4 text-sm font-bold text-slate-600">Cancel</button><button type="submit" disabled={busy} className="min-h-11 flex-1 rounded-xl bg-slate-900 px-4 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Recording...' : 'Record Movement'}</button></div>
                </form>}
              </div>}
            </section>

            {canClose && <section className={cardClass} aria-labelledby="close-shift-title">
              <div className="flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-full bg-amber-100 text-amber-700"><LockKeyhole size={18}/></span><div><h2 id="close-shift-title" className="text-base font-bold">Close Shift</h2><p className="text-xs text-slate-500">Count and enter the actual cash in this drawer.</p></div></div>
              {showCloseForm ? <form onSubmit={e => { e.preventDefault(); void close(); }} className="mt-5"><label className="block text-sm font-semibold">Actual cash ({currencyLabel})<input required min="0" max="1000000" step="0.01" type="number" inputMode="decimal" value={actual} onChange={e => setActual(e.target.value)} placeholder="0.00" className={inputClass} /></label><div className="mt-4 flex gap-2"><button type="button" disabled={busy} onClick={() => { setActual(''); setShowCloseForm(false); }} className="min-h-11 flex-1 rounded-xl bg-slate-100 px-4 text-sm font-bold text-slate-600">Cancel</button><button type="submit" disabled={busy} className="min-h-11 flex-1 rounded-xl bg-[#ffca28] px-4 text-sm font-bold text-slate-950 hover:bg-[#ffd74d] disabled:opacity-50">{busy ? 'Closing...' : 'Confirm Close'}</button></div></form> : <button type="button" onClick={() => setShowCloseForm(true)} className="mt-5 min-h-11 rounded-xl bg-[#ffca28] px-5 text-sm font-bold text-slate-950">Enter actual cash</button>}
            </section>}
          </div>
        </>}
      </>}

      {showTerminalInfo && <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/65 p-4" onMouseDown={event => { if (event.target === event.currentTarget) setShowTerminalInfo(false); }}><section ref={terminalDialog} role="dialog" aria-modal="true" aria-label="Terminal information" className="w-full max-w-md rounded-2xl bg-white p-5 text-slate-900 shadow-2xl"><div className="flex items-center justify-between gap-3"><h2 className="text-lg font-bold">Terminal Info</h2><button type="button" onClick={() => setShowTerminalInfo(false)} aria-label="Close terminal information" className="flex h-10 w-10 items-center justify-center rounded-lg hover:bg-slate-100"><X size={19}/></button></div><dl className="mt-4 divide-y divide-slate-100 text-sm">{[['Company', terminalContext?.companyName], ['Branch', terminalContext?.branchName || summary?.branchName], ['Terminal', terminalContext?.terminalName || summary?.terminalName], ['Terminal code', terminalContext?.terminalCode], ['Device', summary?.deviceName], ['Shift', currentShift?.shift_number]].map(([label, value]) => <div key={label} className="flex justify-between gap-4 py-3"><dt className="text-slate-500">{label}</dt><dd className="break-words text-right font-semibold">{value || '—'}</dd></div>)}</dl><p className="mt-3 text-xs text-slate-500">Terminal settings are managed in Administration.</p></section></div>}
    </div>
  </section>;
}
