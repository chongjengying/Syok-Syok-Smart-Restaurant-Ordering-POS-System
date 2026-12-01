import { ShoppingBag } from "lucide-react";
import { usePosMoney } from "../../hooks/usePosMoney";
import { translate } from "../../utils/i18n";

export default function OrderItemLine({
  name,
  quantity,
  amount,
  options = [],
  note,
  takeaway = false,
  voided = false,
  currencyCode,
  lang = "en",
}) {
  const { money: formatMoney } = usePosMoney(currencyCode);
  const tr = (key, variables) => translate(lang, key, variables);
  return (
    <div
      className={`flex items-start gap-3 py-4 sm:gap-4 ${voided ? "text-slate-400" : "text-slate-950"}`}
    >
      <span
        aria-label={tr("orderQuantity", { count: quantity })}
        className="flex h-9 min-w-9 shrink-0 items-center justify-center rounded-lg bg-[#F3F4F5] px-2 text-sm font-bold tabular-nums"
      >
        {quantity}×
      </span>
      <div className="min-w-0 flex-1">
        <p
          className={`break-words text-base font-bold leading-6 ${voided ? "line-through" : ""}`}
        >
          {name}
        </p>
        {options.map((option) => (
          <p
            key={option.id}
            className="mt-1 text-sm leading-relaxed text-slate-500"
          >
            {option.groupName ? `${option.groupName}: ` : ""}
            {option.name || option.id}
            {Number(option.quantity) > 1 ? ` ×${option.quantity}` : ""}
            {Number(option.totalPrice ?? option.priceAdjustment) !== 0 &&
            Number.isFinite(Number(option.totalPrice ?? option.priceAdjustment))
              ? ` (${formatMoney(option.totalPrice ?? option.priceAdjustment)})`
              : ""}
          </p>
        ))}
        {note && (
          <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-[#8A6712]">
            {tr("notePrefix", { note })}
          </p>
        )}
        {takeaway && (
          <span className="mt-2 inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-600">
            <ShoppingBag className="h-3 w-3" />
            {tr("takeaway")}
          </span>
        )}
        {voided && (
          <p className="mt-1 text-xs font-semibold">{tr("orderVoidedItem")}</p>
        )}
      </div>
      <strong
        className={`shrink-0 pt-1 text-base tabular-nums ${voided ? "line-through" : ""}`}
      >
        {formatMoney(amount)}
      </strong>
    </div>
  );
}
