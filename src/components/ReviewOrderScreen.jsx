import React, { useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  MessageSquare,
  Send,
  ShoppingBag,
  UtensilsCrossed,
} from "lucide-react";
import {
  calculateCartPreviewTotals,
  getCartItemCount,
  getCartItemPreviewTotal,
} from "../services/cart.service";
import { soundFx } from "../utils/audio";
import { translate, translatePackaging } from "../utils/i18n";
import OrderItemLine from "./orders/OrderItemLine";
import { usePosMoney } from "../hooks/usePosMoney";

export default function ReviewOrderScreen({
  cart = [],
  activeOrder,
  diningMode,
  selectedTable,
  isAddOn,
  isSending = false,
  submitError,
  takeawayPackaging = [],
  onTakeawayPackagingChange,
  onEdit,
  onConfirm,
  lang = "en",
}) {
  const tr = (key, variables) => translate(lang, key, variables);
  const [confirming, setConfirming] = useState(false);
  const [confirmationError, setConfirmationError] = useState("");
  const inFlight = useRef(false);
  const busy = isSending || confirming;
  const previewTotals = calculateCartPreviewTotals(cart);
  const itemCount = getCartItemCount(cart);
  const hasStoredTotals = Boolean(
    activeOrder?.id && !activeOrder.isLocalDraft && activeOrder.total != null,
  );
  const totals = hasStoredTotals
    ? activeOrder
    : { ...previewTotals, discount: 0 };
  const { money } = usePosMoney(activeOrder?.currencyCode);
  const notedItems = cart.filter((item) => item.specialRequest?.trim());
  const packagingOptions = [
    "CUP_LID",
    "PAPER_BAG",
    "TAKEAWAY_BOX",
    "CUTLERY",
    "STRAW",
    "SAUCE",
    "NAPKIN",
  ];
  const destination =
    diningMode === "dine-in"
      ? tr("tableNumber", { number: selectedTable || "-" })
      : tr("takeaway");
  const name = (dish) =>
    lang === "zh" && dish.nameZh
      ? dish.nameZh
      : lang === "ms" && dish.nameMs
        ? dish.nameMs
        : dish.name;
  const confirm = async () => {
    if (busy || inFlight.current || !cart.length) return;
    inFlight.current = true;
    setConfirming(true);
    setConfirmationError("");
    soundFx.playTap();
    try {
      if (!onConfirm) throw new Error(tr("orderSendUnavailable"));
      const result = await onConfirm(Number(totals.total));
      if (result?.error)
        setConfirmationError(result.error.message || tr("unexpectedRetry"));
    } catch (error) {
      setConfirmationError(error?.message || tr("unexpectedRetry"));
    } finally {
      inFlight.current = false;
      setConfirming(false);
    }
  };

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#F5F6F8] text-[#121212]">
      <header className="grid h-16 shrink-0 grid-cols-[44px_1fr_44px] items-center bg-[#121212] px-4 text-white sm:grid-cols-[1fr_auto_1fr] sm:px-6">
        <button
          type="button"
          onClick={onEdit}
          disabled={busy}
          aria-label={tr("editOrder")}
          className="flex min-h-11 items-center gap-2 text-sm font-semibold text-slate-300 transition-colors hover:text-[#D8B632] disabled:opacity-50"
        >
          <ArrowLeft className="h-5 w-5" />
          <span className="hidden sm:inline">{tr("editOrder")}</span>
        </button>
        <h1 className="text-center text-base font-bold tracking-wide">
          {tr("reviewOrder")}
        </h1>
        <div aria-hidden="true" />
      </header>
      <main className="min-h-0 flex-1 overflow-y-auto px-4 sm:px-6">
        <div className="flex min-h-full items-center justify-center py-6 sm:py-8">
          <section
            aria-label={tr("orderReviewCard")}
            className="w-full max-w-3xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-[0_12px_36px_rgba(15,23,42,0.08)]"
          >
            <header className="flex flex-wrap items-center justify-between gap-4 bg-[#121212] px-5 py-5 text-white sm:px-7">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#D8B632] text-[#241D09]">
                  {diningMode === "takeaway" ? (
                    <ShoppingBag className="h-6 w-6" />
                  ) : (
                    <UtensilsCrossed className="h-6 w-6" />
                  )}
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-400">
                    {tr("orderDestination")}
                  </p>
                  <h2 className="mt-1 text-xl font-bold">{destination}</h2>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold text-slate-200">
                  {tr(itemCount === 1 ? 'orderOneItem' : 'orderItemCount', { count: itemCount })}
                </span>
                {isAddOn && (
                  <span className="rounded-full bg-[#D8B632]/15 px-3 py-1.5 text-xs font-semibold text-[#E6C85D]">
                    {tr("addOnRoundLabel")}
                  </span>
                )}
              </div>
            </header>
            <div className="space-y-5 px-5 py-5 sm:px-7 sm:py-6">
              <section aria-label={tr("orderItemsToSend")}>
                <div className="mb-1 flex items-center justify-between gap-3">
                  <h3 className="text-sm font-bold text-slate-700">
                    {tr(isAddOn ? "newItemsRound" : "orderReviewItems")}
                  </h3>
                  <span className="text-xs text-slate-400">
                    {tr("orderLineTotal")}
                  </span>
                </div>
                <div className="divide-y divide-slate-100">
                  {cart.map((item, index) => {
                    const options = [
                      ...new Map(
                        [
                          item.portion,
                          ...(item.selectedOptions?.length
                            ? item.selectedOptions
                            : item.selectedAddOns || []),
                        ]
                          .filter(Boolean)
                          .map((option) => [option.id, option]),
                      ).values(),
                    ];
                    return (
                      <OrderItemLine
                        key={`${item.dish.id}-${index}`}
                        name={name(item.dish)}
                        quantity={item.quantity}
                        amount={getCartItemPreviewTotal(item)}
                        options={options}
                        takeaway={
                          diningMode === "dine-in" &&
                          item.serviceMode === "TAKEAWAY"
                        }
                        currencyCode={totals.currencyCode}
                        lang={lang}
                      />
                    );
                  })}
                  {!cart.length && (
                    <p
                      role="status"
                      className="py-8 text-center text-sm text-slate-500"
                    >
                      {tr("orderNoNewItems")}
                    </p>
                  )}
                </div>
              </section>
              {notedItems.length > 0 ? (
                <section
                  aria-label={tr("specialNote")}
                  className="rounded-2xl border border-[#EFE1AD] bg-[#FFFCF2] px-4 py-4"
                >
                  <h3 className="mb-2 flex items-center gap-2 text-xs font-bold text-[#8A6712]">
                    <MessageSquare className="h-4 w-4" />
                    {tr("specialNote")}
                  </h3>
                  {notedItems.map((item, index) => (
                    <p
                      key={`${item.dish.id}-${index}`}
                      className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-700"
                    >
                      {notedItems.length > 1 ? `${name(item.dish)}: ` : ""}
                      {item.specialRequest}
                    </p>
                  ))}
                </section>
              ) : (
                <p className="flex items-center gap-2 text-xs text-slate-400">
                  <MessageSquare className="h-3.5 w-3.5" />
                  {tr("noSpecialNote")}
                </p>
              )}
              {diningMode === "takeaway" && (
                <fieldset
                  disabled={busy || !onTakeawayPackagingChange}
                  className="rounded-2xl border border-slate-200 p-4"
                >
                  <legend className="px-1 text-sm font-bold text-slate-800">
                    {tr("takeawayPackaging")}
                  </legend>
                  <p className="mb-3 text-xs leading-relaxed text-slate-500">
                    {tr("packagingHelp")}
                  </p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {packagingOptions.map((value) => {
                      const selected = takeawayPackaging.includes(value);
                      return (
                        <label
                          key={value}
                          className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm ${selected ? "border-[#D8B632] bg-[#FFF8DE] font-semibold text-[#6E5410]" : "border-slate-200 text-slate-600"}`}
                        >
                          <input
                            type="checkbox"
                            checked={selected}
                            onChange={() =>
                              onTakeawayPackagingChange?.(
                                selected
                                  ? takeawayPackaging.filter(
                                      (entry) => entry !== value,
                                    )
                                  : [...takeawayPackaging, value],
                              )
                            }
                            className="h-4 w-4 shrink-0 accent-[#A17D15]"
                          />
                          {translatePackaging(lang, value)}
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              )}
              <section aria-label={tr("orderPriceSummary")} className="space-y-3 border-t border-slate-200 pt-5 text-sm tabular-nums">
                <div className="flex justify-between gap-4"><span className="text-slate-500">{tr("reviewEstimatedSubtotal")}</span><strong>{money(previewTotals.subtotal)}</strong></div>
                {hasStoredTotals && Number(activeOrder.discount) > 0 && <div className="flex justify-between gap-4 text-emerald-700"><span>{tr("discount")}{activeOrder.adjustmentMetadata?.voucher?.code && ` · ${activeOrder.adjustmentMetadata.voucher.code}`}{(activeOrder.adjustmentMetadata?.promotions || []).filter(promotion => promotion.name).map(promotion => ` · ${promotion.name}`)}</span><strong>−{money(activeOrder.discount)}</strong></div>}
                <div className="flex justify-between gap-4"><span className="text-slate-500">{tr(isAddOn ? "reviewWholeOrderTax" : "tax")}</span><strong>{hasStoredTotals && activeOrder.tax != null ? money(activeOrder.tax) : tr("reviewCalculatedByServer")}</strong></div>
                <div className="flex justify-between gap-4"><span className="text-slate-500">{tr(isAddOn ? "reviewWholeOrderServiceCharge" : "serviceCharge")}</span><strong>{hasStoredTotals && activeOrder.serviceCharge != null ? money(activeOrder.serviceCharge) : tr("reviewCalculatedByServer")}</strong></div>
                {hasStoredTotals && Number(activeOrder.rounding) !== 0 && Number.isFinite(Number(activeOrder.rounding)) && <div className="flex justify-between gap-4"><span className="text-slate-500">{tr("orderRounding")}</span><strong>{money(activeOrder.rounding)}</strong></div>}
                <div className="flex justify-between gap-4 border-t border-slate-200 pt-4"><span className="font-bold">{tr(isAddOn ? "reviewWholeOrderSavedTotal" : "reviewSavedTotal")}</span><strong className="text-lg text-[#80600D]">{hasStoredTotals ? money(activeOrder.total) : tr("reviewWaitingForSave")}</strong></div>
                {(hasStoredTotals || isAddOn) && <p className="text-xs leading-relaxed text-slate-500">{tr(isAddOn ? "reviewAddOnSavedHelp" : "reviewSavedHelp")}</p>}
              </section>
              {(submitError || confirmationError) && (
                <div
                  role="alert"
                  className="flex gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
                >
                  <AlertTriangle className="h-5 w-5 shrink-0" />
                  {submitError || confirmationError}
                </div>
              )}
            </div>
            <footer className="sticky bottom-0 space-y-4 border-t border-slate-100 bg-white px-5 pb-5 pt-4 sm:px-7 sm:pb-6">
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={onEdit}
                  className="flex min-h-14 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  <ArrowLeft className="h-4 w-4 shrink-0" />
                  {tr("editOrder")}
                </button>
                <button
                  type="button"
                  disabled={busy || !cart.length}
                  onClick={() => void confirm()}
                  className="flex min-h-14 items-center justify-center gap-2 rounded-xl bg-[#D8B632] px-3 text-sm font-bold text-[#241D09] hover:bg-[#C5A32D] disabled:bg-slate-100 disabled:text-slate-400"
                >
                  {busy ? (
                    <>
                      <Loader2 className="h-5 w-5 animate-spin" />
                      {tr("processing")}
                    </>
                  ) : (
                    <>
                      {tr(
                        diningMode === "takeaway" ? "continuePay" : "sendOrder",
                      )}
                      <Send className="h-5 w-5 shrink-0" />
                    </>
                  )}
                </button>
              </div>
              <p className="flex items-start justify-center gap-2 text-center text-xs leading-relaxed text-slate-500">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                {tr(
                  diningMode === "takeaway"
                    ? "takeawayPaymentNotice"
                    : "dineInSubmitNotice",
                )}
              </p>
            </footer>
          </section>
        </div>
      </main>
    </div>
  );
}
