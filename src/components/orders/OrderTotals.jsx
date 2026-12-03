import { usePosMoney } from "../../hooks/usePosMoney";
import { translate } from "../../utils/i18n";

export default function OrderTotals({
  order,
  compact = false,
  totalLabel,
  lang = "en",
}) {
  const tr = (key) => translate(lang, key);
  const { money } = usePosMoney(order.currencyCode);
  const hasBreakdown =
    !compact ||
    ["discount", "tax", "serviceCharge", "rounding"].some(
      (key) => Number(order[key] || 0) !== 0,
    );
  const voucher = order.adjustmentMetadata?.voucher;
  const promotionNames = (order.adjustmentMetadata?.promotions || [])
    .map((promotion) => promotion.name)
    .filter(Boolean);
  return (
    <section
      aria-label={tr("orderPriceSummary")}
      className="space-y-3 border-t border-slate-200 pt-5 text-sm tabular-nums"
    >
      {hasBreakdown && (
        <>
          <div className="flex justify-between gap-4">
            <span className="text-slate-500">{tr("subtotal")}</span>
            <span className="font-semibold text-slate-800">
              {money(order.subtotal)}
            </span>
          </div>
          {Number(order.discount) > 0 && (
            <div className="flex items-start justify-between gap-4 text-emerald-700">
              <div>
                <p className="font-semibold">{tr("discount")}</p>
                {voucher?.code && (
                  <p className="mt-1 text-xs">{voucher.code}</p>
                )}
                {promotionNames.length > 0 && (
                  <p className="mt-1 text-xs">{promotionNames.join(" · ")}</p>
                )}
              </div>
              <strong>−{money(order.discount)}</strong>
            </div>
          )}
          {Number(order.tax) > 0 && (
            <div className="flex justify-between gap-4">
              <span className="text-slate-500">
                {order.taxName || tr("tax")}
                {order.taxMode === "INCLUSIVE"
                  ? ` (${tr("receiptIncluded")})`
                  : ""}
              </span>
              <span className="font-semibold text-slate-800">
                {money(order.tax)}
              </span>
            </div>
          )}
          {Number(order.serviceCharge) > 0 && (
            <div className="flex justify-between gap-4">
              <span className="text-slate-500">
                {order.serviceChargeName || tr("serviceCharge")}
              </span>
              <span className="font-semibold text-slate-800">
                {money(order.serviceCharge)}
              </span>
            </div>
          )}
          {Number(order.rounding) !== 0 &&
            Number.isFinite(Number(order.rounding)) && (
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">{tr("orderRounding")}</span>
                <span className="font-semibold text-slate-800">
                  {money(order.rounding)}
                </span>
              </div>
            )}
        </>
      )}
      <div
        className={`flex items-baseline justify-between gap-4 ${hasBreakdown ? "border-t border-slate-200 pt-4" : ""}`}
      >
        <span className="text-lg font-bold text-slate-950">
          {totalLabel || tr("total")}
        </span>
        <strong className="text-3xl font-extrabold tracking-tight text-[#80600D]">
          {money(order.total)}
        </strong>
      </div>
    </section>
  );
}
