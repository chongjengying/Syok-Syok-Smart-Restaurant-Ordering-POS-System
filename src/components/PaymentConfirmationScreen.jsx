import React, { useEffect, useState } from 'react';
import { CheckCircle2, Printer, ReceiptText } from 'lucide-react';
import { translate } from '../utils/i18n';
import { useManualQrPayment } from '../hooks/useManualQrPayment';
import { usePosDisplaySettings } from '../hooks/usePosDisplaySettings';
import { printReceipt } from '../utils/printReceipt';
import { getReceipt } from '../services/payment.service';
import ThermalReceipt from './ThermalReceipt';
import { getRestaurantLogoUrl } from '../repositories/systemSettings.repository';


export default function PaymentConfirmationScreen({ confirmation, onDone, lang = 'en' }) {
  const tr = (key, variables) => translate(lang, key, variables);
  const { order, paymentMethod, receivedAmount, changeAmount, paymentReference } = confirmation;
  const [savedReceipt, setSavedReceipt] = useState(null);
  const [receiptLoading, setReceiptLoading] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    setReceiptLoading(true);
    void getReceipt(order.id, { signal: controller.signal })
      .then(({ data }) => {
        if (!controller.signal.aborted && data?.receipt?.order_id === order.id) setSavedReceipt(data.receipt);
      })
      .catch(() => {})
      .finally(() => { if (!controller.signal.aborted) setReceiptLoading(false); });
    return () => controller.abort();
  }, [order.id]);
  const snapshot = savedReceipt?.order_id === order.id ? savedReceipt : null;
  const payments = (order.payments || []).filter(payment => payment.status === 'PAID');
  const methods = [...new Set(payments.map(payment => payment.paymentMethod))];
  const confirmedMethod = methods.length === 1 ? methods[0] : paymentMethod;
  const { settings: qrSettings } = useManualQrPayment(confirmedMethod === 'QR');
  const displaySettings = usePosDisplaySettings(true, true);
  const restaurantSnapshot = snapshot?.restaurant_snapshot;
  const receiptSettings = restaurantSnapshot?.configuration_snapshot_version === 1
    ? { ...displaySettings, logoUrl: getRestaurantLogoUrl(restaurantSnapshot.logo_path || ''), restaurantInfo: restaurantSnapshot.restaurant_info, receiptConfig: restaurantSnapshot.receipt_config, timezone: restaurantSnapshot.timezone }
    : displaySettings;
  const receiptOrder = { ...order, issuedAt: snapshot?.issued_at, staffName: snapshot?.cashier_snapshot?.name || order.staffName, payments: payments.length ? payments : [{
    status: 'PAID', paymentMethod: confirmedMethod, paymentNumber: order.paymentNumber,
    amount: order.total, receivedAmount, changeAmount,
  }] };
  const fulfillmentContinues = order.items.some((item) =>
    ['SUBMITTED', 'PREPARING', 'READY'].includes(item.itemStatus),
  );

  return (
    <div className="flex h-full w-full flex-col items-center overflow-y-auto bg-[#121212] p-3 text-white sm:p-6">
      <div className="my-auto w-full max-w-xl shrink-0 overflow-hidden rounded-3xl border border-white/10 bg-white text-[#121212] shadow-2xl">
        <div className="bg-emerald-500 p-4 text-center sm:p-7">
          <CheckCircle2 className="mx-auto h-12 w-12 sm:h-16 sm:w-16" />
          <h1 className="mt-3 text-2xl font-black uppercase">{tr('paymentConfirmed')}</h1>
          <p className="mt-1 text-sm font-semibold">
            {fulfillmentContinues
              ? tr('fulfillmentContinues')
              : tr('paymentPersisted')}
          </p>
        </div>

        <div className="p-4 sm:p-6">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-2 sm:p-3">
            <ThermalReceipt id="printable-receipt" order={receiptOrder} settings={receiptSettings} receiptNumber={snapshot?.receipt_number} paymentReference={confirmedMethod === 'QR' ? paymentReference : undefined} lang={lang} />
          </div>
          {fulfillmentContinues && (
            <div className="mt-4 rounded-xl border border-sky-200 bg-sky-50 p-3 text-xs font-semibold text-sky-800">
              {tr('paidKitchenNotice')}
            </div>
          )}
          {confirmedMethod === 'QR' && qrSettings.imageUrl && (
            <div className="mt-4 rounded-xl border border-sky-200 bg-sky-50 p-3 text-center">
              <p className="text-xs font-bold text-sky-800">{qrSettings.displayName}</p>
              <img src={qrSettings.imageUrl} alt="DuitNow QR" className="mx-auto mt-2 h-28 w-28 rounded-lg bg-white object-contain p-1" />
            </div>
          )}
          <div className="no-print mt-6 grid grid-cols-2 gap-3">
            <button disabled={receiptLoading} aria-busy={receiptLoading} onClick={() => printReceipt(document.getElementById('printable-receipt'), { copies: receiptSettings?.receiptConfig?.copies, paperWidth: receiptSettings?.receiptConfig?.paperSize })} className="flex items-center justify-center gap-2 rounded-xl border border-gray-300 px-4 py-3 text-sm font-bold disabled:opacity-50">
              <Printer className="h-4 w-4" /> {tr('printReceipt')}
            </button>
            <button onClick={onDone} className="flex items-center justify-center gap-2 rounded-xl bg-[#121212] px-4 py-3 text-sm font-bold text-[#D4AF37]">
              <ReceiptText className="h-4 w-4" /> {tr('done')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
