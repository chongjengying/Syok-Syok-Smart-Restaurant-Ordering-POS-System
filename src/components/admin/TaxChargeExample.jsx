import React, { useState } from "react";
import { taxChargeExample } from "../../utils/taxCharges";
import { usePosMoney } from "../../hooks/usePosMoney";
export default function TaxChargeExample({ settings }) {
  const [subtotal, setSubtotal] = useState("100.00"),
    [discount, setDiscount] = useState("10.00"),
    [orderType, setOrderType] = useState("DINE_IN");
  const { money } = usePosMoney(settings.currency_code);
  let result, error;
  try {
    result = taxChargeExample(settings, subtotal, discount, orderType);
  } catch (cause) {
    error = cause.message;
  }
  return (
    <section
      role="region"
      aria-label="Tax and service charge example"
      className="space-y-3 rounded-xl border bg-slate-50 p-4"
    >
      <h3 className="font-bold">Tax and service charge example</h3>
      <p className="text-xs text-slate-600">
        Illustration only: one eligible item using the displayed settings. Both
        charges use the amount after discount; tax is not charged on service
        charge. Inclusive tax is already in the price. Actual orders use saved
        item rates and per-item rounding.
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-xs">
          Example subtotal
          <input
            inputMode="decimal"
            value={subtotal}
            onChange={(event) => setSubtotal(event.target.value)}
            className="mt-1 w-full rounded border p-2"
          />
        </label>
        <label className="text-xs">
          Example discount
          <input
            inputMode="decimal"
            value={discount}
            onChange={(event) => setDiscount(event.target.value)}
            className="mt-1 w-full rounded border p-2"
          />
        </label>
        <label className="text-xs">
          Example order type
          <select
            value={orderType}
            onChange={(event) => setOrderType(event.target.value)}
            className="mt-1 w-full rounded border p-2"
          >
            <option value="DINE_IN">Dine-in</option>
            <option value="TAKEAWAY">Takeaway</option>
          </select>
        </label>
      </div>
      {error ? (
        <p role="status" className="text-sm text-amber-800">
          {error}
        </p>
      ) : (
        <dl className="space-y-1 text-sm tabular-nums">
          {[
            ["Eligible subtotal", result.base],
            [
              settings.tax_mode === "INCLUSIVE" ? "Tax (included)" : "Tax",
              result.tax,
            ],
            ["Service charge", result.service],
            ["Rounding", result.rounding],
            ["Total", result.total],
          ].map(([label, cents]) => (
            <div key={label} className="flex justify-between gap-3">
              <dt>{label}</dt>
              <dd className="font-bold">{money(cents / 100)}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
