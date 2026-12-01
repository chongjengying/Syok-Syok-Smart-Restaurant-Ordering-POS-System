import { usePosMoney } from '../hooks/usePosMoney';
import { translate, translateStatus } from '../utils/i18n';

export function ReceiptLine({ label, children, emphasized = false }) {
  return (
    <div className={`thermal-receipt-line${emphasized ? ' thermal-receipt-total' : ''}`}>
      <span>{label}</span>
      <strong>{children}</strong>
    </div>
  );
}

export function ReceiptPaper({ id, settings, title, timestamp, children, lang = 'en' }) {
  const config = settings?.receiptConfig || {};
  const info = settings?.restaurantInfo || {};
  const phone = info.phone || info.phoneNumber;
  const registration = info.registrationNumber || info.registration_no;
  const address = [info.addressLine1, info.addressLine2, info.city, info.state, info.postcode, info.country].filter(Boolean).join(', ');
  const heading = config.headerGreeting || config.receiptHeader;
  const footer = config.footerNote || config.receiptFooter;
  const date = timestamp ? new Date(timestamp) : null;
  const formattedDate = date && Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat(
    { en: 'en-MY', ms: 'ms-MY', zh: 'zh-MY' }[lang] || 'en-MY',
    { dateStyle: 'medium', timeStyle: 'short', timeZone: settings?.timezone || 'Asia/Kuala_Lumpur' },
  ).format(date) : '';

  return (
    <article id={id} className="thermal-receipt" data-paper-size={String(config.paperSize) === '58mm' ? '58mm' : '80mm'}>
      <header className="thermal-receipt-heading">
        {config.showLogo && settings?.logoUrl && <img src={settings.logoUrl} alt="" onError={(event) => { event.currentTarget.hidden = true; }} />}
        {config.showCompanyName !== false && config.showRestaurantName !== false && <strong>{info.name || info.restaurantName || 'Restaurant'}</strong>}
        {config.showRegistrationNumber !== false && registration && <div>Reg. {registration}</div>}
        {config.showAddress !== false && address && <div>{address}</div>}
        {config.showPhoneNumber !== false && config.showPhone !== false && phone && <div>Tel. {phone}</div>}
        {config.showTaxDetails !== false && config.showTaxNumber !== false && info.taxRegistrationNumber && <div>Tax No. {info.taxRegistrationNumber}</div>}
        {heading && <div className="thermal-receipt-note">{heading}</div>}
        <h2>{title}</h2>
        {formattedDate && <div>{formattedDate}</div>}
      </header>
      {children}
      <footer className="thermal-receipt-heading thermal-receipt-section">
        {footer && <div className="thermal-receipt-note">{footer}</div>}
        <div>{config.thankYouMessage || translate(lang, 'thankYou')}</div>
      </footer>
    </article>
  );
}

export default function ThermalReceipt({ id, order, settings, receiptNumber, receiptStatus, branchName, terminalName, paymentReference, lang = 'en' }) {
  const tr = (key, values) => translate(lang, key, values);
  const { money } = usePosMoney(order.currencyCode);
  const config = settings?.receiptConfig || {};
  const items = (order.items || []).filter((item) => item.itemStatus !== 'VOIDED');
  const payments = (order.payments || []).filter((payment) => payment.status === 'PAID' || payment.status === 'REFUNDED');
  const latestPayment = payments.at(-1);
  const cashier = latestPayment?.cashierName || order.staffName;
  const voucher = order.adjustmentMetadata?.voucher;
  const voucherCode = typeof voucher === 'string' ? voucher : voucher?.code;
  const promotions = Array.isArray(order.adjustmentMetadata?.promotions) ? order.adjustmentMetadata.promotions : [];
  const title = order.paymentStatus === 'PAID' ? tr('receipt') : tr('receiptBill');

  return (
    <ReceiptPaper id={id} settings={settings} title={title} timestamp={order.issuedAt || latestPayment?.paidAt || order.createdAt} lang={lang}>
      <div className="thermal-receipt-section">
        {receiptNumber && <ReceiptLine label={tr('receipt')}>{receiptNumber}</ReceiptLine>}
        {config.showOrderNumber !== false && order.orderNumber && <ReceiptLine label={tr('order')}>{order.orderNumber}</ReceiptLine>}
        {(branchName || terminalName) && <div>{[branchName, terminalName].filter(Boolean).join(' · ')}</div>}
        {order.diningMode === 'takeaway' && <div>{tr('takeaway')}</div>}
        {config.showTableNumber !== false && order.table?.tableNumber && <ReceiptLine label={tr('table')}>{order.table.tableNumber}</ReceiptLine>}
        {config.showStaffName !== false && cashier && <ReceiptLine label={tr('cashier')}>{cashier}</ReceiptLine>}
      </div>

      <div className="thermal-receipt-section">
        <ReceiptLine label={tr('receiptItems')}>{tr('amount')}</ReceiptLine>
        {items.map((item) => (
          <div key={item.id} className="thermal-receipt-item">
            <ReceiptLine label={`${item.quantity} × ${item.name}`}>{money(item.lineSubtotal ?? item.subtotal ?? item.lineTotal)}</ReceiptLine>
            {(item.options || []).map((option, index) => (
              <div key={option.id || index} className="thermal-receipt-option">
                <ReceiptLine label={`+ ${option.groupName ? `${option.groupName}: ` : ''}${option.name}${option.quantity > 1 ? ` ×${option.quantity}` : ''}`}>
                  {Number(option.totalPrice) !== 0 && option.totalPrice != null ? money(option.totalPrice) : null}
                </ReceiptLine>
              </div>
            ))}
            {config.showItemNotes !== false && (item.specialRequest || item.note) && <div className="thermal-receipt-option thermal-receipt-note">{item.specialRequest || item.note}</div>}
          </div>
        ))}
        {items.length === 0 && <div>{tr('noPersistedItems')}</div>}
      </div>

      <div className="thermal-receipt-section">
        <ReceiptLine label={tr('subtotal')}>{money(order.subtotal)}</ReceiptLine>
        {config.showDiscount !== false && Number(order.discount) > 0 && <>
          <ReceiptLine label={tr('discount')}>{money(-Number(order.discount))}</ReceiptLine>
          {voucherCode && <div className="thermal-receipt-option">{tr('receiptVoucher')} {voucherCode}</div>}
          {promotions.map((promotion) => <div className="thermal-receipt-option" key={promotion.promotionId || promotion.name}>{promotion.name}</div>)}
        </>}
        {config.showTaxDetails !== false && config.showTax !== false && Number(order.tax) !== 0 && (
          <ReceiptLine label={`${order.taxName || tr('tax')}${order.taxMode === 'INCLUSIVE' ? ` (${tr('receiptIncluded')})` : ''}`}>{money(order.tax)}</ReceiptLine>
        )}
        {config.showServiceCharge !== false && Number(order.serviceCharge) !== 0 && <ReceiptLine label={order.serviceChargeName || tr('serviceCharge')}>{money(order.serviceCharge)}</ReceiptLine>}
        {Number(order.rounding) !== 0 && order.rounding != null && <ReceiptLine label={tr('receiptRounding')}>{money(order.rounding)}</ReceiptLine>}
        <ReceiptLine label={order.paymentStatus === 'PAID' ? tr('totalPaid') : tr('grandTotal')} emphasized>{money(order.total)}</ReceiptLine>
      </div>

      <div className="thermal-receipt-section">
        {config.showPaymentMethod !== false && payments.map((payment, index) => (
          <div key={payment.id || index} className="thermal-receipt-item">
            <ReceiptLine label={payment.paymentMethod}>{money(payment.amount)}</ReceiptLine>
            {payment.paymentNumber && <ReceiptLine label={tr('paymentNumber')}>{payment.paymentNumber}</ReceiptLine>}
            {payment.paymentMethod === 'CASH' && payment.receivedAmount != null && <ReceiptLine label={tr('cashReceived')}>{money(payment.receivedAmount)}</ReceiptLine>}
            {payment.paymentMethod === 'CASH' && payment.changeAmount != null && <ReceiptLine label={tr('change')}>{money(payment.changeAmount)}</ReceiptLine>}
            {(payment.reference || (payment === latestPayment && paymentReference)) && <ReceiptLine label={tr('receiptPaymentReference')}>{payment.reference || paymentReference}</ReceiptLine>}
          </div>
        ))}
        <div>{tr('paymentStatus', { status: translateStatus(lang, receiptStatus || order.paymentStatus || 'UNPAID') })}</div>
      </div>
    </ReceiptPaper>
  );
}
