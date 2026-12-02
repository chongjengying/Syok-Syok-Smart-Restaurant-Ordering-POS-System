import { useEffect, useId, useRef, useState } from "react";
import {
  CheckCircle2,
  ChevronRight,
  Loader2,
  Search,
  Sparkles,
  Tag,
  Ticket,
  X,
} from "lucide-react";
import AccessibleDialog from "./admin/AccessibleDialog";
import { listAvailableVouchers } from "../features/vouchers/voucherRepository";
import { usePosMoney } from "../hooks/usePosMoney";
import { translate } from "../utils/i18n";

export default function OrderDiscountPanel({
  order,
  canApplyVoucher = false,
  onApplyVoucher,
  onRemoveVoucher,
  disabled = false,
  lockedReason = "",
  onBusyChange,
  lang = "en",
}) {
  const { money: formatMoney } = usePosMoney(order?.currencyCode);
  const tr = (key, variables) => translate(lang, key, variables);
  const codeInputId = useId();
  const [open, setOpen] = useState(false);
  const [catalog, setCatalog] = useState([]);
  const [loading, setLoading] = useState(Boolean(order?.id && canApplyVoucher && !disabled));
  const [loadError, setLoadError] = useState("");
  const [revision, setRevision] = useState(0);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState("AVAILABLE");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const [resolvedOrder, setResolvedOrder] = useState(null);
  const submitting = useRef(false);
  const currentOrder = resolvedOrder?.id === order?.id ? resolvedOrder : order;
  const voucher = currentOrder?.adjustmentMetadata?.voucher;
  const promotions = currentOrder?.adjustmentMetadata?.promotions || [];
  const savings = Number(currentOrder?.discount || 0);
  const eligibleCount = catalog.filter(
    (entry) => entry.status === "AVAILABLE",
  ).length;
  const query = search.trim().toLowerCase();
  const rows = catalog.filter(
    (entry) =>
      (tab === "AVAILABLE"
        ? entry.status === "AVAILABLE"
        : entry.status !== "AVAILABLE") &&
      `${entry.code} ${entry.name || ""} ${entry.customer_description || entry.description || ""}`
        .toLowerCase()
        .includes(query),
  );
  const locked = disabled || !order?.id || !canApplyVoucher;

  useEffect(() => {
    setResolvedOrder(null);
  }, [order]);
  useEffect(() => {
    setOpen(false);
    setCode("");
    setSearch("");
    setMessage(null);
  }, [order?.id]);
  useEffect(() => {
    if (!order?.id || !canApplyVoucher || disabled) {
      setCatalog([]);
      return undefined;
    }
    let active = true;
    setLoading(true);
    setLoadError("");
    void listAvailableVouchers(order.id)
      .then((result) => {
        if (result.error) throw result.error;
        if (active) setCatalog(result.data || []);
      })
      .catch((error) => {
        if (active) {
          setCatalog([]);
          setLoadError(error?.message || translate(lang, "voucherLoadFailed"));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [
    order?.id,
    order?.subtotal,
    order?.discount,
    canApplyVoucher,
    disabled,
    open,
    revision,
    lang,
  ]);

  const run = async (operation, success) => {
    if (locked || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    onBusyChange?.(true);
    setMessage(null);
    try {
      if (!operation) throw new Error(tr("voucherActionUnavailable"));
      const result = await operation();
      if (!result || result.error)
        throw result?.error || new Error(tr("voucherApplyFailed"));
      if (result.data?.order) setResolvedOrder(result.data.order);
      setCode("");
      setOpen(false);
      setMessage({ tone: "success", text: success });
      setRevision((value) => value + 1);
    } catch (error) {
      setMessage({
        tone: "error",
        text: error?.message || tr("voucherApplyFailed"),
      });
      if (error?.code?.startsWith("VOUCHER_") || error?.code === "ORDER_NOT_EDITABLE") {
        setRevision((value) => value + 1);
      }
    } finally {
      submitting.current = false;
      setBusy(false);
      onBusyChange?.(false);
    }
  };
  const apply = (value) => {
    const normalized = value.trim().toUpperCase();
    if (normalized)
      void run(
        onApplyVoucher && (() => onApplyVoucher(normalized)),
        tr("voucherAppliedSuccess"),
      );
  };
  const browse = () => {
    setMessage(null);
    setSearch("");
    setTab("AVAILABLE");
    setOpen(true);
  };
  const feedback = message && (
    <p
      role={message.tone === "error" ? "alert" : "status"}
      className={`rounded-xl p-3 text-sm leading-relaxed ${message.tone === "error" ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-800"}`}
    >
      {message.text}
    </p>
  );

  if (!canApplyVoucher && !voucher && !promotions.length && savings <= 0)
    return null;
  return (
    <section
      aria-label={tr("voucherPanelTitle")}
      className="overflow-hidden rounded-2xl border border-[#ECDDA7] bg-[#FFFCF3]"
    >
      <header className="flex items-center justify-between gap-3 border-b border-[#EFE5C7] px-5 py-4">
        <div className="flex items-center gap-2.5">
          <Tag className="h-5 w-5 shrink-0 text-[#927113]" />
          <h3 className="text-sm font-bold text-[#302A1C]">
            {tr("voucherPanelTitle")}
          </h3>
        </div>
        {savings > 0 && (
          <span className="shrink-0 rounded-full bg-[#E4F3E7] px-2.5 py-1 text-xs font-bold text-emerald-800">
            −{formatMoney(savings)}
          </span>
        )}
      </header>
      <div className="space-y-4 p-5">
        {promotions.map((promotion, index) => (
          <div
            key={promotion.promotionId || index}
            className="flex items-start gap-3 text-sm"
          >
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#927113]" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-slate-800">{promotion.name}</p>
              <p className="mt-0.5 text-xs text-slate-500">
                {tr("voucherAutoPromotion")}
              </p>
            </div>
            {Number(promotion.discount) > 0 && (
              <strong className="text-emerald-800">
                −{formatMoney(promotion.discount)}
              </strong>
            )}
          </div>
        ))}
        {voucher && (
          <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-white p-3.5">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-700" />
            <div className="min-w-0 flex-1">
              <p className="break-all font-bold text-slate-900">
                {voucher.code}
              </p>
              <p className="mt-0.5 text-xs text-emerald-700">
                {tr("voucherAppliedLabel")}
              </p>
            </div>
            {canApplyVoucher && onRemoveVoucher && (
              <button
                type="button"
                aria-label={tr("voucherRemove")}
                disabled={locked || busy}
                onClick={() =>
                  void run(onRemoveVoucher, tr("voucherRemovedSuccess"))
                }
                className="min-h-11 rounded-lg px-3 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
              >
                {tr("voucherRemove")}
              </button>
            )}
          </div>
        )}
        {canApplyVoucher && (
          <>
            <button
              type="button"
              disabled={locked || busy}
              aria-label={`${tr(voucher ? "voucherChange" : "voucherSelect")}${loading ? "" : ` · ${eligibleCount} ${tr("voucherAvailableWord")}`}`}
              onClick={browse}
              className="flex min-h-[60px] w-full items-center gap-3 rounded-xl border border-[#DEC97F] bg-white px-4 py-3 text-left transition-colors hover:bg-[#FFF8DC] disabled:opacity-50"
            >
              <Ticket className="h-5 w-5 shrink-0 text-[#927113]" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold text-slate-900">
                  {tr(voucher ? "voucherChange" : "voucherSelect")}
                </span>
                <span className="mt-0.5 block text-xs text-slate-500">
                  {loading
                    ? tr("voucherLoading")
                    : loadError
                      ? tr("voucherBrowseRetry")
                      : tr("voucherAvailableCount", { count: eligibleCount })}
                </span>
              </span>
              <ChevronRight className="h-5 w-5 shrink-0 text-[#927113]" />
            </button>
            {!voucher && (
              <div>
                <label
                  htmlFor={codeInputId}
                  className="mb-2 block text-xs font-semibold text-slate-600"
                >
                  {tr("voucherCodeLabel")}
                </label>
                <form
                  className="flex gap-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    apply(code);
                  }}
                >
                  <input
                    id={codeInputId}
                    aria-label={tr("voucherCodeLabel")}
                    value={code}
                    disabled={locked || busy}
                    onChange={(event) =>
                      setCode(event.target.value.toUpperCase())
                    }
                    maxLength={60}
                    autoComplete="off"
                    placeholder={tr("voucherCodePlaceholder")}
                    className="min-h-[52px] min-w-0 flex-1 rounded-xl border border-[#E2D6B3] bg-white px-3 text-sm font-semibold text-slate-900 placeholder:font-normal"
                  />
                  <button
                    type="submit"
                    disabled={!code.trim() || locked || busy}
                    className="inline-flex min-h-[52px] min-w-[92px] items-center justify-center gap-2 rounded-xl bg-[#D8B632] px-4 text-sm font-bold text-[#241D09] hover:bg-[#C5A32D] disabled:bg-[#ECE8DD] disabled:text-slate-500"
                  >
                    {busy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      tr("voucherApply")
                    )}
                  </button>
                </form>
              </div>
            )}
          </>
        )}
        {lockedReason && (
          <p className="text-xs leading-relaxed text-slate-600">
            {lockedReason}
          </p>
        )}
        {!open && feedback}
      </div>
      {open && (
        <AccessibleDialog
          title={tr("voucherPickerTitle")}
          onClose={() => {
            if (!submitting.current) setOpen(false);
          }}
          className="max-w-3xl"
          panelClassName="rounded-3xl bg-[#F8F9FA] shadow-2xl"
        >
          <header className="sticky top-0 z-10 space-y-5 border-b border-slate-200 bg-white px-6 pb-5 pt-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="mb-1 text-xs font-bold uppercase tracking-widest text-[#927113]">
                  {tr("voucherOffersEyebrow")}
                </p>
                <h2 className="text-2xl font-bold text-slate-950">
                  {tr("voucherPickerTitle")}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {voucher
                    ? tr("voucherReplacementHelp")
                    : tr("voucherChooseHelp")}
                </p>
              </div>
              <button
                type="button"
                aria-label={tr("voucherClose")}
                disabled={busy}
                onClick={() => setOpen(false)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200 disabled:opacity-50"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <label className="relative block">
              <Search className="pointer-events-none absolute left-4 top-4 h-5 w-5 text-slate-400" />
              <input
                autoFocus
                aria-label={tr("voucherSearch")}
                placeholder={tr("voucherSearch")}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="min-h-[52px] w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-12 pr-4 text-base"
              />
            </label>
            <div
              role="tablist"
              aria-label={tr("voucherEligibility")}
              className="flex gap-2"
              onKeyDown={event => {
                if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
                event.preventDefault();
                const next = event.key === 'Home' ? 'AVAILABLE' : event.key === 'End' ? 'UNAVAILABLE' : tab === 'AVAILABLE' ? 'UNAVAILABLE' : 'AVAILABLE';
                setTab(next);
                event.currentTarget.querySelector(`[data-voucher-tab="${next}"]`)?.focus();
              }}
            >
              {[
                ["AVAILABLE", "voucherAvailableTab", eligibleCount],
                [
                  "UNAVAILABLE",
                  "voucherUnavailableTab",
                  catalog.length - eligibleCount,
                ],
              ].map(([value, key, count]) => (
                <button
                  type="button"
                  role="tab"
                  key={value}
                  id={`${codeInputId}-${value}`}
                  data-voucher-tab={value}
                  tabIndex={tab === value ? 0 : -1}
                  aria-controls={`${codeInputId}-offers`}
                  aria-selected={tab === value}
                  onClick={() => setTab(value)}
                  className={`min-h-11 rounded-full px-4 text-sm font-semibold ${tab === value ? "bg-[#18181B] text-white" : "bg-slate-100 text-slate-600"}`}
                >
                  {tr(key)}{" "}
                  <span
                    className={`ml-2 rounded-full px-2 py-0.5 text-xs ${tab === value ? "bg-white/15" : "bg-white"}`}
                  >
                    {count}
                  </span>
                </button>
              ))}
            </div>
          </header>
          <div
            id={`${codeInputId}-offers`}
            role="tabpanel"
            aria-labelledby={`${codeInputId}-${tab}`}
            aria-label={tr(
              tab === "AVAILABLE"
                ? "voucherAvailableTab"
                : "voucherUnavailableTab",
            )}
            className="min-h-[240px] space-y-4 p-6"
          >
            {feedback}
            {loading && (
              <p
                role="status"
                className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500"
              >
                <Loader2 className="h-5 w-5 animate-spin" />
                {tr("voucherLoading")}
              </p>
            )}
            {loadError && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
              >
                <p>{loadError}</p>
                <button
                  type="button"
                  onClick={() => setRevision((value) => value + 1)}
                  className="mt-3 min-h-11 rounded-lg border border-red-200 bg-white px-4 font-bold"
                >
                  {tr("voucherRetry")}
                </button>
              </div>
            )}
            {!loading &&
              !loadError &&
              rows.map((entry) => (
                <article
                  key={entry.id}
                  className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
                >
                  <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
                    <div
                      className={`flex w-full shrink-0 items-center justify-center rounded-xl px-4 py-5 text-center sm:w-28 ${entry.status === "AVAILABLE" ? "bg-[#FFF3C7] text-[#80600D]" : "bg-slate-100 text-slate-500"}`}
                    >
                      <div>
                        <strong className="block text-2xl font-extrabold">
                          {entry.voucher_type === "PERCENTAGE"
                            ? `${Number(entry.value)}%`
                            : formatMoney(entry.value)}
                        </strong>
                        <span className="mt-1 block text-[11px] font-bold uppercase tracking-widest">
                          {tr("voucherOff")}
                        </span>
                      </div>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-base font-bold text-slate-950">
                        {entry.name || entry.code}
                      </p>
                      {entry.name && entry.name !== entry.code && <p className="mt-1 break-all font-mono text-xs font-semibold tracking-wide text-slate-500">
                        {entry.code}
                      </p>}
                      {(entry.customer_description || entry.description) && (
                        <p className="mt-2 text-sm leading-relaxed text-slate-600">
                          {entry.customer_description || entry.description}
                        </p>
                      )}
                      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                        <span>
                          {Number(entry.min_spend) > 0
                            ? tr("voucherMinSpend", {
                                amount: formatMoney(entry.min_spend),
                              })
                            : tr("voucherNoMinimum")}
                        </span>
                        {Number(entry.max_discount) > 0 && (
                          <span>
                            {tr("voucherMaxSaving", {
                              amount: formatMoney(entry.max_discount),
                            })}
                          </span>
                        )}
                        {entry.expires_at && (
                          <span>
                            {tr("voucherValidUntil", {
                              date: new Date(
                                entry.expires_at,
                              ).toLocaleDateString(
                                lang === "zh"
                                  ? "zh-CN"
                                  : lang === "ms"
                                    ? "ms-MY"
                                    : "en-MY",
                              ),
                            })}
                          </span>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label={`${tr("voucherApply")} ${entry.code}`}
                      disabled={
                        entry.status !== "AVAILABLE" ||
                        locked ||
                        busy ||
                        voucher?.code === entry.code
                      }
                      onClick={() => apply(entry.code)}
                      className="inline-flex min-h-[52px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#D8B632] px-5 text-sm font-bold text-[#241D09] hover:bg-[#C5A32D] disabled:bg-slate-100 disabled:text-slate-500"
                    >
                      {busy ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : voucher?.code === entry.code ? (
                        tr("voucherAppliedLabel")
                      ) : (
                        tr("voucherApply")
                      )}
                    </button>
                  </div>
                  {entry.status !== "AVAILABLE" && (
                    <p className="border-t border-slate-100 bg-slate-50 px-5 py-3 text-sm text-slate-600">
                      {translate(lang, `voucherStatus_${entry.status}`) ===
                      `voucherStatus_${entry.status}`
                        ? entry.statusLabel || entry.status
                        : tr(`voucherStatus_${entry.status}`)}
                    </p>
                  )}
                </article>
              ))}
            {!loading && !loadError && !rows.length && (
              <div className="py-10 text-center">
                <Ticket className="mx-auto mb-3 h-9 w-9 text-slate-300" />
                <p className="font-semibold text-slate-700">
                  {query
                    ? tr("voucherSearchEmpty")
                    : tr(
                        tab === "AVAILABLE"
                          ? "voucherNoAvailable"
                          : "voucherNoUnavailable",
                      )}
                </p>
                <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-slate-500">
                  {query ? tr("voucherSearchHelp") : tr("voucherEmptyHelp")}
                </p>
              </div>
            )}
          </div>
          <footer className="sticky bottom-0 flex items-center justify-between gap-4 border-t border-slate-200 bg-white px-6 py-4">
            <p className="text-xs leading-relaxed text-slate-500">
              {tr("voucherOnePerOrder")}
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={() => setOpen(false)}
              className="min-h-11 rounded-xl border border-slate-200 px-5 text-sm font-bold"
            >
              {tr("voucherDone")}
            </button>
          </footer>
        </AccessibleDialog>
      )}
    </section>
  );
}
