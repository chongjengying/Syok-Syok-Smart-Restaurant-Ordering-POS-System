import React from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Clock,
  CreditCard,
  Loader2,
  Plus,
  RefreshCw,
  ShoppingBag,
  UtensilsCrossed,
} from "lucide-react";
import { useOrder } from "../hooks/useOrder";
import { groupOrderRounds } from "../services/order-rounds.service";
import { translate, translateStatus } from "../utils/i18n";
import OrderItemLine from "./orders/OrderItemLine";
import OrderTotals from "./orders/OrderTotals";

export default function OrderDetailScreen({
  orderId,
  canPay = false,
  canAddItems = false,
  onBack,
  onAddItems,
  onPayment,
  onSplitBill,
  lang = "en",
}) {
  const tr = (key, variables) => translate(lang, key, variables);
  const { order, isLoading, error, refresh } = useOrder(
    orderId,
    Boolean(orderId),
  );
  const hasUnsentItems =
    order?.items.some((item) => item.itemStatus === "DRAFT") || false;
  const activeStatus =
    order &&
    ["DRAFT", "CONFIRMED", "PREPARING", "READY", "SERVED"].includes(
      order.status,
    );
  const canAdd = Boolean(
    canAddItems &&
    onAddItems &&
    activeStatus &&
    order.paymentStatus === "UNPAID" &&
    !error,
  );
  const paymentReady = Boolean(
    order &&
    ["CONFIRMED", "PREPARING", "READY", "SERVED"].includes(order.status) &&
    ["UNPAID", "PARTIALLY_PAID"].includes(order.paymentStatus) &&
    order.items.some(item => !['VOIDED', 'CANCELLED'].includes(item.itemStatus)) &&
    Boolean(order.paymentStatus === 'PARTIALLY_PAID' ? onSplitBill : onPayment) &&
    !hasUnsentItems &&
    !error,
  );
  const destination =
    order?.diningMode === "dine-in"
      ? tr("tableNumber", { number: order.table?.tableNumber || "-" })
      : tr("takeaway");
  const retry = (
    <button
      type="button"
      onClick={refresh}
      className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-lg border border-red-200 bg-white px-4 font-semibold"
    >
      <RefreshCw className="h-4 w-4" />
      {tr("retry")}
    </button>
  );

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#F5F6F8] text-[#121212]">
      <header className="grid h-16 shrink-0 grid-cols-[44px_1fr_44px] items-center bg-[#121212] px-4 text-white sm:grid-cols-[1fr_auto_1fr] sm:px-6">
        <button
          type="button"
          onClick={onBack}
          aria-label={tr("order")}
          className="flex min-h-11 items-center gap-2 text-sm font-semibold text-slate-300 hover:text-[#D8B632]"
        >
          <ArrowLeft className="h-5 w-5" />
          <span className="hidden sm:inline">{tr("order")}</span>
        </button>
        <h1 className="text-center text-base font-bold tracking-wide">
          {tr("orderDetailsTitle")}
        </h1>
        <button
          type="button"
          onClick={refresh}
          disabled={isLoading}
          aria-label={tr("orderRefresh")}
          className="ml-auto flex h-11 w-11 items-center justify-center rounded-full text-slate-300 hover:bg-white/10 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`} />
        </button>
      </header>
      <main className="min-h-0 flex-1 overflow-y-auto px-4 sm:px-6">
        <div className="flex min-h-full items-center justify-center py-6 sm:py-8">
          <article
            aria-label={tr("orderDetailsTitle")}
            className="w-full max-w-3xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-[0_12px_36px_rgba(15,23,42,0.08)]"
          >
            {isLoading ? (
              <div
                role="status"
                className="flex min-h-80 items-center justify-center gap-3 text-sm text-slate-500"
              >
                <Loader2 className="h-5 w-5 animate-spin" />
                {tr("orderDetailsLoading")}
              </div>
            ) : !order ? (
              <div
                role="alert"
                className="m-6 rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700"
              >
                <p className="flex items-start gap-2">
                  <AlertTriangle className="h-5 w-5 shrink-0" />
                  {error || tr("orderNotFound")}
                </p>
                {retry}
              </div>
            ) : (
              <>
                <header className="bg-[#121212] px-5 py-5 text-white sm:px-7">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#D8B632] text-[#241D09]">
                        {order.diningMode === "takeaway" ? (
                          <ShoppingBag className="h-6 w-6" />
                        ) : (
                          <UtensilsCrossed className="h-6 w-6" />
                        )}
                      </div>
                      <div>
                        <p className="text-xs text-slate-400">{destination}</p>
                        <h2 className="mt-1 break-all text-xl font-bold">
                          {order.orderNumber}
                        </h2>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <span className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold text-slate-200">
                        {translateStatus(lang, order.status)}
                      </span>
                      <span
                        className={`rounded-full px-3 py-1.5 text-xs font-semibold ${order.paymentStatus === "PAID" ? "bg-emerald-400/15 text-emerald-300" : "bg-[#D8B632]/15 text-[#E6C85D]"}`}
                      >
                        {translateStatus(lang, order.paymentStatus)}
                      </span>
                    </div>
                  </div>
                  <p className="mt-4 flex items-center gap-1.5 text-xs text-slate-400">
                    <Clock className="h-3.5 w-3.5" />
                    {new Date(order.createdAt).toLocaleString(
                      lang === "zh"
                        ? "zh-CN"
                        : lang === "ms"
                          ? "ms-MY"
                          : "en-MY",
                    )}
                  </p>
                </header>
                <div className="space-y-6 px-5 py-5 sm:px-7 sm:py-6">
                  {error && (
                    <div
                      role="alert"
                      className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
                    >
                      <p>{error}</p>
                      {retry}
                    </div>
                  )}
                  <section aria-label={tr("orderRounds")} className="space-y-5">
                    {groupOrderRounds(order.items).map((round) => (
                      <section
                        key={round.roundNo}
                        aria-label={
                          round.isAddOn
                            ? tr("addOnRound", { number: round.roundNo })
                            : tr("round", { number: round.roundNo })
                        }
                      >
                        <div className="flex items-center justify-between gap-3 rounded-lg bg-[#F5F6F7] px-3 py-2.5">
                          <h3 className="text-xs font-bold text-slate-600">
                            {round.isAddOn
                              ? tr("addOnRound", { number: round.roundNo })
                              : tr("round", { number: round.roundNo })}
                          </h3>
                          <span className="text-xs font-medium text-slate-500">
                            {translateStatus(lang, round.status)}
                          </span>
                        </div>
                        <div className="divide-y divide-slate-100">
                          {round.items.map((item) => (
                            <OrderItemLine
                              key={item.id}
                              name={item.name}
                              quantity={item.quantity}
                              amount={item.subtotal}
                              options={item.options}
                              note={item.specialRequest}
                              takeaway={
                                order.diningMode === "dine-in" &&
                                item.serviceMode === "TAKEAWAY"
                              }
                              voided={["VOIDED", "CANCELLED"].includes(
                                item.itemStatus,
                              )}
                              currencyCode={order.currencyCode}
                              lang={lang}
                            />
                          ))}
                        </div>
                      </section>
                    ))}
                    {!order.items.length && (
                      <p
                        role="status"
                        className="py-6 text-center text-sm text-slate-500"
                      >
                        {tr("noPersistedItems")}
                      </p>
                    )}
                  </section>
                  <OrderTotals order={order} lang={lang} />
                </div>
                <footer className="sticky bottom-0 space-y-3 border-t border-slate-100 bg-white px-5 py-5 sm:px-7">
                  {canPay &&
                    !paymentReady &&
                    ["UNPAID", "PARTIALLY_PAID"].includes(
                      order.paymentStatus,
                    ) && (
                      <p className="text-sm leading-relaxed text-[#8A6712]">
                        {tr(
                          hasUnsentItems
                            ? "unsentPayment"
                            : "orderPaymentUnavailable",
                        )}
                      </p>
                    )}
                  {order.paymentStatus === "PAID" && (
                    <p className="text-sm text-emerald-700">
                      {tr("billFullyPaid")}
                    </p>
                  )}
                  {order.status === "CANCELLED" && (
                    <p className="text-sm text-slate-500">
                      {tr("orderCancelledReadonly")}
                    </p>
                  )}
                  <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
                    {canAdd && (
                      <button
                        type="button"
                        onClick={onAddItems}
                        className="inline-flex min-h-14 items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 text-sm font-bold text-slate-700 hover:bg-slate-50"
                      >
                        <Plus className="h-4 w-4" />
                        {tr("addItems")}
                      </button>
                    )}
                    {canPay &&
                      order.paymentStatus === "UNPAID" &&
                      onSplitBill && (
                        <button
                          type="button"
                          disabled={!paymentReady}
                          onClick={onSplitBill}
                          className="min-h-14 rounded-xl border border-slate-200 px-5 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                        >
                          {tr("splitBill")}
                        </button>
                      )}
                    {canPay &&
                      ["UNPAID", "PARTIALLY_PAID"].includes(
                        order.paymentStatus,
                      ) && (
                        <button
                          type="button"
                          disabled={!paymentReady}
                          onClick={
                            order.paymentStatus === "PARTIALLY_PAID"
                              ? onSplitBill
                              : onPayment
                          }
                          className="inline-flex min-h-14 items-center justify-center gap-2 rounded-xl bg-[#D8B632] px-5 text-sm font-bold text-[#241D09] hover:bg-[#C5A32D] disabled:bg-slate-100 disabled:text-slate-400"
                        >
                          <CreditCard className="h-5 w-5" />
                          {tr(
                            order.paymentStatus === "PARTIALLY_PAID"
                              ? "payRemaining"
                              : "viewBillPay",
                          )}
                        </button>
                      )}
                  </div>
                </footer>
              </>
            )}
          </article>
        </div>
      </main>
    </div>
  );
}
