import AccessibleDialog from './admin/AccessibleDialog';
import OrderDiscountPanel from './OrderDiscountPanel';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowLeft, Banknote, CheckCircle, Loader2, Smartphone, X } from 'lucide-react';
import { useOrder } from '../hooks/useOrder';
import { usePaymentCapabilities } from '../hooks/usePaymentCapabilities';
import { usePaymentSummary } from '../hooks/usePaymentSummary';
import { calculateCashTender } from '../services/cash-payment.service';
import { parseMoneyToCents } from '../services/split-payment.service';
import { processPayment, processSplitPayment } from '../services/payment.service';
import { groupOrderRounds } from '../services/order-rounds.service';
import { soundFx } from '../utils/audio';
import { getUserErrorMessage } from '../shared/errorMessages';
import { translate, translatePackaging, translateStatus } from '../utils/i18n';

import { usePosMoney } from '../hooks/usePosMoney';
const METHOD_DETAILS = {
  CASH: { icon: Banknote, label: 'Cash' },
  QR: { icon: Smartphone, label: 'QR / E-wallet' },
};

export default function PaymentScreen({ orderId, onBack, onPaymentSubmit, onApplyVoucher, onRemoveVoucher, canApplyVoucher = false, lang = 'en' }) {
  const tr = (key, variables) => translate(lang, key, variables);
  const { order: loadedOrder, isLoading: isLoadingOrder, error: orderError } = useOrder(orderId, Boolean(orderId));
  const [voucherOrder, setVoucherOrder] = useState(null);
  const order = voucherOrder?.id === orderId ? voucherOrder : loadedOrder;
  const { money, currencyLabel } = usePosMoney(order?.currencyCode);
  useEffect(() => { setVoucherOrder(null); }, [loadedOrder]);
  const { methods: capabilities, isLoading: isLoadingMethods, error: capabilitiesError, refresh } = usePaymentCapabilities();
  const { summary, isLoading: isLoadingSummary, error: summaryError, refetch } = usePaymentSummary(orderId, Boolean(orderId));
  const [selectedMethod, setSelectedMethod] = useState('CASH');
  const [providerId, setProviderId] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [receivedInput, setReceivedInput] = useState('');
  const [referenceInput, setReferenceInput] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [isCompleting, setIsCompleting] = useState(false);
  const [paymentError, setPaymentError] = useState('');
  const [earlyPaymentAcknowledged, setEarlyPaymentAcknowledged] = useState(false);
  const [showQrConfirmation, setShowQrConfirmation] = useState(false);
  const [voucherBusy, setVoucherBusy] = useState(false);
  const paymentAttempt = useRef(null);
  const paymentInFlight = useRef(false);
  const [needsSummaryRefresh, setNeedsSummaryRefresh] = useState(false);

  const paymentMethods = useMemo(() => capabilities
    .map((capability) => ({ ...capability, method: String(capability.method || '').toUpperCase().replace(/[-_ ]/g, '') }))
    .filter((capability) => ['CASH', 'QR', 'EWALLET'].includes(capability.method))
    .map((capability) => capability.method === 'EWALLET' ? { ...capability, method: 'QR' } : capability)
    .filter((capability, index, list) => list.findIndex((entry) => entry.method === capability.method) === index), [capabilities]);
  const selectedCapability = paymentMethods.find((entry) => entry.method === selectedMethod && entry.available);
  const providers = useMemo(() => selectedCapability?.providers || [], [selectedCapability]);
  const outstanding = Number(summary?.remainingAmount ?? order?.total ?? 0);
  const orderTotal = Number(summary?.orderTotal ?? order?.total ?? 0);
  const paid = Number(summary?.paidAmount ?? 0);
  const amountCents = parseMoneyToCents(amountInput || outstanding.toFixed(2));
  const amount = amountCents === null ? 0 : amountCents / 100;
  const receivedCents = parseMoneyToCents(receivedInput || amount.toFixed(2));
  const cashTender = selectedMethod === 'CASH' && amountCents !== null && receivedCents !== null
    ? calculateCashTender(amount, receivedCents / 100) : null;
  const providerRequired = selectedMethod === 'QR';
  const selectedProvider = providers.find((provider) => provider.providerId === providerId);
  const hasUnsentItems = order?.items.some((item) => item.itemStatus === 'DRAFT') || false;
  const takeawayAwaitingPayment = Boolean(order?.diningMode === 'takeaway' && order.status === 'DRAFT' && order.paymentStatus === 'UNPAID' && hasUnsentItems);
  const hasActiveKitchenItems = order?.items.some((item) => ['SUBMITTED', 'PREPARING', 'READY'].includes(item.itemStatus)) || false;
  const orderPayable = Boolean(order
    && (takeawayAwaitingPayment || ['CONFIRMED', 'PREPARING', 'READY', 'SERVED'].includes(order.status))
    && ['UNPAID', 'PARTIALLY_PAID'].includes(summary?.paymentStatus || order.paymentStatus)
    && (takeawayAwaitingPayment || !hasUnsentItems));
  const canAddPayment = Boolean(orderPayable && selectedCapability && amount > 0 && amount <= outstanding
    && (!takeawayAwaitingPayment || Math.round(amount * 100) === Math.round(outstanding * 100))
    && (selectedMethod !== 'CASH' || cashTender)
    && (!providerRequired || selectedProvider)
    && (!hasActiveKitchenItems || earlyPaymentAcknowledged)
    && !isProcessing && !voucherBusy && !isLoadingSummary && !summaryError && !needsSummaryRefresh);
  const canComplete = Boolean(summary?.paymentStatus === 'PAID' && Number(summary.remainingAmount) === 0 && !isProcessing && !isCompleting && !isLoadingSummary && !summaryError && !needsSummaryRefresh);

  useEffect(() => {
    const first = paymentMethods.find((method) => method.available)?.method;
    if (first && !paymentMethods.some((method) => method.method === selectedMethod && method.available)) setSelectedMethod(first);
  }, [paymentMethods, selectedMethod]);

  useEffect(() => {
    setAmountInput(outstanding.toFixed(2));
  }, [orderId, outstanding]);

  useEffect(() => {
    if (!providers.some((provider) => provider.providerId === providerId)) setProviderId(providers[0]?.providerId || '');
  }, [providerId, providers]);

  const addPayment = async () => {
    if (!canAddPayment || paymentInFlight.current) return;
    paymentInFlight.current = true;
    soundFx.playTap();
    setPaymentError('');
    setIsProcessing(true);
    const method = String(selectedMethod || '').toUpperCase().replace(/[-_ ]/g, '') === 'EWALLET' ? 'QR' : selectedMethod;
    const tendered = selectedMethod === 'CASH' ? cashTender.receivedAmount : amount;
    let result;
    let paymentRecorded = false;
    try {
      const signature = `${orderId}|${takeawayAwaitingPayment}|${method}|${amount.toFixed(2)}|${tendered.toFixed(2)}|${providerId}|${referenceInput.trim()}`;
      if (paymentAttempt.current?.signature !== signature) {
        paymentAttempt.current = { signature, key: crypto.randomUUID() };
      }
      if (takeawayAwaitingPayment) {
        result = await processPayment(orderId, method, amount, paymentAttempt.current.key,
          tendered, true, referenceInput.trim(), providerRequired ? providerId : null);
      } else {
        result = await processSplitPayment({
          orderId,
          splitType: amount === outstanding ? 'FULL' : 'AMOUNT',
          paymentMethod: method,
          amount: amount.toFixed(2),
          receivedAmount: tendered.toFixed(2),
          providerId: providerRequired ? providerId : null,
          paymentReference: referenceInput.trim() || null,
          idempotencyKey: paymentAttempt.current.key,
        });
      }
      if (result.error) {
        setPaymentError(getUserErrorMessage(result.error, 'Payment could not be recorded.'));
        soundFx.playRemove();
        return;
      }
      // A successful charge must be reconciled before another can be started.
      // Keep the controls locked if the authoritative balance cannot be read.
      paymentRecorded = true;
      setNeedsSummaryRefresh(true);
      const refreshed = await refetch();
      if (refreshed.error || !refreshed.data) {
        setPaymentError(tr('paymentRecordedRefreshFailed'));
        return;
      }
      paymentAttempt.current = null;
      setNeedsSummaryRefresh(false);
      soundFx.playSuccess();
      setAmountInput('');
      setReceivedInput('');
      setReferenceInput('');
    } catch (error) {
      setPaymentError(paymentRecorded ? tr('paymentRecordedRefreshFailed') : getUserErrorMessage(error, 'Payment could not be recorded.'));
    } finally {
      paymentInFlight.current = false;
      setIsProcessing(false);
    }
  };

  const retrySummary = async () => {
    if (paymentInFlight.current) return;
    paymentInFlight.current = true;
    setIsProcessing(true);
    try {
      const refreshed = await refetch();
      if (refreshed.error || !refreshed.data) {
        setPaymentError(tr('paymentBalanceRefreshFailed'));
        return;
      }
      paymentAttempt.current = null;
      setNeedsSummaryRefresh(false);
      setPaymentError('');
      setAmountInput('');
      setReceivedInput('');
      setReferenceInput('');
    } catch {
      setPaymentError(tr('paymentBalanceRefreshFailed'));
    } finally {
      paymentInFlight.current = false;
      setIsProcessing(false);
    }
  };

  const completeOrder = async () => {
    if (!canComplete) return;
    setIsCompleting(true);
    setPaymentError('');
    try {
      const result = await onPaymentSubmit({
        orderId,
        paymentMethod: 'MULTIPLE',
        receivedAmount: paid,
        changeAmount: 0,
        paymentReference: summary.payments.map((payment) => payment.paymentNumber).join(', '),
        alreadyPaid: true,
      });
      if (result?.error) setPaymentError(getUserErrorMessage(result.error, 'Order could not be completed.'));
    } catch (error) {
      setPaymentError(getUserErrorMessage(error, 'Order could not be completed.'));
    } finally {
      setIsCompleting(false);
    }
  };

  const updateVoucher = async operation => {
    if (isProcessing || isCompleting || needsSummaryRefresh || paid > 0) return { error: new Error(tr('voucherPaymentLocked')) };
    if (!operation) return { error: new Error(tr('voucherActionUnavailable')) };
    const result = await operation();
    if (!result || result.error) return result || { error: new Error(tr('voucherApplyFailed')) };
    if (result.data?.order) setVoucherOrder(result.data.order);
    const refreshed = await refetch();
    if (refreshed.error || !refreshed.data) {
      return { error: new Error('Voucher updated, but payment details could not be refreshed. Reopen payment to reload the total.') };
    }
    setAmountInput(Number(refreshed.data.remainingAmount).toFixed(2));
    paymentAttempt.current = null;
    return result;
  };
  const requestVoucher = code => updateVoucher(onApplyVoucher && (() => onApplyVoucher(code)));
  const removeVoucher = () => updateVoucher(onRemoveVoucher);

  const orderItems = useMemo(() => order?.items || [], [order?.items]);

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#F5F6F8] text-[#121212]">
      <header className="flex min-h-14 shrink-0 items-center justify-between gap-3 bg-[#121212] px-4 py-1 text-white sm:min-h-16 sm:px-6">
        <button onClick={onBack} disabled={isProcessing} className="flex min-h-11 items-center gap-2 text-sm font-bold text-gray-300 hover:text-[#D4AF37] disabled:opacity-50">
          <ArrowLeft className="h-5 w-5" /> {tr('order')}
        </button>
        <h1 className="font-black uppercase tracking-wider">{tr('payment')}</h1>
        <span className="font-black text-[#D4AF37]">{money(outstanding)}</span>
      </header>

      <main className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-7">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-3 sm:gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
          <section className="overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-sm">
            {isLoadingOrder ? <div className="flex min-h-96 items-center justify-center gap-3 text-gray-500"><Loader2 className="h-6 w-6 animate-spin" /> {tr('loadingOrder')}</div> : orderError || !order ? (
              <div className="m-6 flex gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"><AlertTriangle className="h-5 w-5" /> {orderError || tr('orderNotFound')}</div>
            ) : <>
              <div className="flex flex-wrap items-start justify-between gap-3 bg-[#121212] p-4 text-white sm:p-5">
                <div className="min-w-0"><p className="text-xs font-bold text-[#D4AF37]">{order.diningMode === 'dine-in' ? tr('tableNumber', { number: order.table?.tableNumber || '-' }) : tr('takeaway')}</p><h2 className="mt-1 text-base font-black wrap-anywhere sm:text-xl">{order.orderNumber}</h2></div>
                <div className="text-right text-xs"><p>{translateStatus(lang, order.status)}</p><p className="mt-1 text-amber-300">{translateStatus(lang, summary?.paymentStatus || order.paymentStatus)}</p></div>
              </div>
              <div className="p-4 sm:p-5">
                {order.diningMode === 'takeaway' && order.takeawayPackaging.length > 0 && <div className="mb-4 rounded-xl border border-sky-200 bg-sky-50 p-3"><p className="text-[10px] font-black uppercase text-sky-800">{tr('packaging')}</p><p className="mt-1 text-xs font-semibold text-sky-900">{order.takeawayPackaging.map((entry) => translatePackaging(lang, entry)).join(' · ')}</p></div>}
                <div className="max-h-72 space-y-4 overflow-y-auto">
                  {groupOrderRounds(orderItems).map((round) => <section key={round.roundNo}><p className="mb-2 text-[10px] font-black text-amber-800">{round.isAddOn ? tr('addOnRound', { number: round.roundNo }) : tr('round', { number: round.roundNo })}</p><div className="space-y-3">{round.items.map((item) => <div key={item.id} className="flex justify-between gap-4 border-b border-gray-100 pb-3 text-sm"><div><p className="font-bold">{item.name} <span className="text-gray-500">x{item.quantity}</span></p>{item.specialRequest && <p className="text-xs text-amber-700">Note: {item.specialRequest}</p>}</div><strong>{money(item.subtotal)}</strong></div>)}</div></section>)}
                </div>
                <div className="ml-auto mt-5 max-w-sm space-y-2 text-sm">
                  <div className="flex justify-between"><span>{tr('subtotal')}</span><span>{money(order.subtotal)}</span></div>
                  {order.discount > 0 && <div className="flex justify-between font-semibold text-emerald-700"><span>{tr('discount')}</span><span>-{money(order.discount)}</span></div>}
                  <div className="flex justify-between"><span>{order.taxName || tr('tax')}{order.taxMode === 'INCLUSIVE' ? ` (${tr('receiptIncluded')})` : ''}</span><span>{money(order.tax)}</span></div>
                  {order.serviceCharge > 0 && <div className="flex justify-between"><span>{order.serviceChargeName || tr('serviceCharge')}</span><span>{money(order.serviceCharge)}</span></div>}
                  <div className="flex justify-between border-t-2 border-[#121212] pt-3 text-xl font-black"><span>{tr('total')}</span><span>{money(order.total)}</span></div>
                </div>
              </div>
            </>}
          </section>

          <section className="min-w-0 rounded-3xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="grid grid-cols-3 gap-2 break-words text-center text-sm sm:text-base [&>div]:min-w-0 [&>div]:px-2 sm:[&>div]:px-3">
              <div className="rounded-xl bg-slate-100 p-3"><p className="text-[10px] font-black uppercase text-slate-500">Order Total</p><strong>{money(orderTotal)}</strong></div>
              <div className="rounded-xl bg-emerald-50 p-3"><p className="text-[10px] font-black uppercase text-emerald-700">Paid</p><strong>{money(paid)}</strong></div>
              <div className="rounded-xl bg-amber-50 p-3"><p className="text-[10px] font-black uppercase text-amber-700">Outstanding</p><strong>{money(outstanding)}</strong></div>
            </div>

            <h2 className="mt-5 font-black">Select payment method</h2>
            {order && <div className="mt-5"><OrderDiscountPanel order={order} canApplyVoucher={canApplyVoucher}
              onApplyVoucher={requestVoucher} onRemoveVoucher={onRemoveVoucher ? removeVoucher : undefined} onBusyChange={setVoucherBusy}
              disabled={isProcessing || isCompleting || needsSummaryRefresh || paid > 0 || isLoadingSummary || Boolean(summaryError)}
              lockedReason={paid > 0 ? tr('voucherPaymentLocked') : ''} lang={lang}/></div>}
            {isLoadingMethods || isLoadingSummary ? <div className="flex h-24 items-center justify-center gap-2 text-sm text-gray-500"><Loader2 className="h-5 w-5 animate-spin" /> Loading payment details...</div> : (
              <div className="mt-3 grid grid-cols-2 gap-3">
                {paymentMethods.map((capability) => {
                  const details = METHOD_DETAILS[capability.method];
                  const Icon = details.icon;
                  const selected = capability.method === selectedMethod;
                  return <button aria-pressed={selected} key={capability.method} disabled={!capability.available || isProcessing || outstanding <= 0} onClick={() => { setSelectedMethod(capability.method); setPaymentError(''); }} className={`rounded-xl border-2 p-4 text-left ${selected ? 'border-[#D4AF37] bg-[#121212] text-white' : 'border-gray-200 bg-white'} disabled:opacity-40`}><div className="flex items-center justify-between"><Icon className="h-5 w-5" />{selected && <CheckCircle className="h-4 w-4 text-[#D4AF37]" />}</div><p className="mt-3 text-sm font-black">{details.label}</p>{!capability.available && <p className="mt-1 text-xs">{tr('paymentMethodUnavailable')}</p>}</button>;
                })}
              </div>
            )}

            {outstanding > 0 && <div className="mt-5 rounded-2xl bg-gray-50 p-4">
              <label htmlFor="payment-amountInput" className="text-xs font-black uppercase text-gray-500">Amount applied to order</label>
              <div className="mt-2 flex items-center rounded-xl border border-gray-300 bg-white px-3"><span className="text-sm font-bold">{currencyLabel}</span><input id="payment-amountInput" inputMode="decimal" value={amountInput} disabled={takeawayAwaitingPayment} onChange={(event) => setAmountInput(event.target.value.replace(/[^0-9.]/g, ''))} placeholder={outstanding.toFixed(2)} className="w-full bg-transparent px-2 py-3 text-right text-lg font-black outline-none disabled:text-gray-500" /></div>
              {takeawayAwaitingPayment && <p className="mt-2 text-xs font-semibold text-sky-800">Full payment submits this takeaway order to the kitchen.</p>}
              {selectedMethod === 'CASH' && <><label htmlFor="payment-receivedInput" className="mt-4 block text-xs font-black uppercase text-gray-500">{tr('cashReceived')}</label><div className="mt-2 flex items-center rounded-xl border border-gray-300 bg-white px-3"><span className="text-sm font-bold">{currencyLabel}</span><input id="payment-receivedInput" inputMode="decimal" value={receivedInput} onChange={(event) => setReceivedInput(event.target.value.replace(/[^0-9.]/g, ''))} placeholder={amount.toFixed(2)} className="w-full bg-transparent px-2 py-3 text-right text-lg font-black outline-none" /></div><div className="mt-3 flex justify-between text-sm"><span>{tr('change')}</span><strong className="text-emerald-700">{money(cashTender?.changeAmount || 0)}</strong></div></>}
              {providerRequired && <><label htmlFor="payment-provider" className="mt-4 block text-xs font-black uppercase text-gray-500">Provider</label><select id="payment-provider" value={providerId} onChange={(event) => setProviderId(event.target.value)} className="mt-2 w-full rounded-xl border bg-white p-3"><option value="">Select provider</option>{providers.map((provider) => <option key={provider.providerId} value={provider.providerId}>{provider.displayName}</option>)}</select><label htmlFor="payment-referenceInput" className="mt-4 block text-xs font-black uppercase text-gray-500">Payment reference <span className="font-normal normal-case">(optional)</span></label><input id="payment-referenceInput" value={referenceInput} onChange={(event) => setReferenceInput(event.target.value)} maxLength={150} placeholder="Reference number" className="mt-2 w-full rounded-xl border bg-white p-3" /></>}
            </div>}

            {orderPayable && hasActiveKitchenItems && <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs font-semibold text-amber-900"><input type="checkbox" checked={earlyPaymentAcknowledged} onChange={(event) => setEarlyPaymentAcknowledged(event.target.checked)} className="mt-0.5 h-4 w-4 accent-[#121212]" /><span>{tr('activeKitchenPaymentWarning')}</span></label>}
            {!orderPayable && order && <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-semibold text-amber-800">{hasUnsentItems ? tr('dineInDraftPaymentWarning') : tr('orderNotPayableState', { status: order.status, paymentStatus: summary?.paymentStatus || order.paymentStatus })}</div>}
            {(paymentError || capabilitiesError || summaryError) && <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700">{paymentError || capabilitiesError || summaryError}{capabilitiesError && <button onClick={() => refresh()} className="ml-2 underline">{tr('retry')}</button>}{needsSummaryRefresh && <button disabled={isProcessing} onClick={() => void retrySummary()} className="ml-2 underline">{tr('retry')}</button>}</div>}

            <button disabled={!canAddPayment} onClick={() => providerRequired ? setShowQrConfirmation(true) : void addPayment()} className="mt-5 w-full rounded-xl bg-emerald-500 px-5 py-4 font-black text-black disabled:cursor-not-allowed disabled:bg-gray-300 disabled:text-gray-500">{isProcessing ? tr('recordingPayment') : 'Confirm Payment'}</button>
            <button disabled={!canComplete} onClick={completeOrder} className="mt-3 w-full rounded-xl bg-[#121212] px-5 py-4 font-black text-[#D4AF37] disabled:cursor-not-allowed disabled:bg-gray-300 disabled:text-gray-500">{isCompleting ? 'Completing...' : 'Complete Order'}</button>

            <div className="mt-5 border-t pt-4">
              <h3 className="font-black">Payment History</h3>
              <div className="mt-3 space-y-2">
                {(summary?.payments || []).length === 0 ? <p className="text-sm text-gray-500">No confirmed payments yet.</p> : summary.payments.map((payment) => <div key={payment.id} className="rounded-xl border p-3 text-sm"><div className="flex justify-between"><strong>{payment.paymentMethod}{payment.providerName ? ` / ${payment.providerName}` : ''}</strong><strong>{money(payment.amount)}</strong></div><p className="mt-1 text-xs text-gray-500">{payment.paymentNumber} · {payment.cashier || '-'} · {new Date(payment.paidAt).toLocaleString()}</p></div>)}
              </div>
            </div>
          </section>
        </div>
      </main>
      {showQrConfirmation && <AccessibleDialog title="Confirm QR / E-wallet Payment" onClose={() => { if (!isProcessing) setShowQrConfirmation(false); }} dismissOnBackdrop={false} className="max-w-md"><div className="flex items-start justify-between"><div><p className="text-xs font-black uppercase text-amber-700">Manual verification</p><h2 className="mt-1 text-xl font-black">Confirm QR / E-wallet Payment</h2></div><button onClick={() => setShowQrConfirmation(false)} disabled={isProcessing} aria-label="Close"><X /></button></div><div className="my-5 rounded-xl bg-slate-50 p-4 text-sm"><p>Have you verified that <strong>{money(amount)}</strong> was received?</p><p className="mt-2">Provider: <strong>{selectedProvider?.displayName}</strong></p><p className="mt-1">Order: <strong>{order?.orderNumber}</strong></p></div><p className="mb-5 text-xs text-slate-500">Physical QR remains manual. Confirm only after checking the merchant app or receipt.</p><div className="grid grid-cols-2 gap-3"><button onClick={() => setShowQrConfirmation(false)} disabled={isProcessing} className="rounded-xl border px-4 py-3 font-bold">Go Back</button><button onClick={() => { setShowQrConfirmation(false); void addPayment(); }} disabled={isProcessing} className="rounded-xl bg-emerald-500 px-4 py-3 font-black">{isProcessing ? 'Confirming...' : 'Yes, Payment Received'}</button></div></AccessibleDialog>}
    </div>
  );
}
