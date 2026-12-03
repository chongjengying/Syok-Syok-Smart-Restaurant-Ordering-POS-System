import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Boxes,
  Download,
  History,
  Plus,
  RefreshCw,
  X,
} from "lucide-react";
import { useInventory } from "../../hooks/useInventory";
import { translate } from "../../utils/i18n";
import AccessibleDialog from "../../components/admin/AccessibleDialog";
import {
  fetchInventoryHistory,
  fetchInventoryProducts,
  persistInventoryAdjustment,
} from "../../repositories/inventory.repository";
import type { InventoryItem } from "../../types/inventory";

// Inventory columns are numeric(14,3). Validate and calculate in thousandths,
// retaining the precision supported by the existing database.
const MAX_QUANTITY = 99_999_999_999_999;
const quantityUnits = (value: unknown): number | null => {
  const text = String(value ?? "").trim();
  if (!/^-?\d+(?:\.\d{1,3})?$/.test(text)) return null;
  const [whole, fraction = ""] = text.replace("-", "").split(".");
  const units = Number(whole) * 1000 + Number(fraction.padEnd(3, "0"));
  return Number.isSafeInteger(units) && units <= MAX_QUANTITY
    ? units * (text.startsWith("-") ? -1 : 1)
    : null;
};
const formatQuantity = (units: number | null) =>
  units === null
    ? "Unavailable"
    : `${units < 0 ? "-" : ""}${Math.floor(Math.abs(units) / 1000)}${
        Math.abs(units) % 1000
          ? "." +
            String(Math.abs(units) % 1000)
              .padStart(3, "0")
              .replace(/0+$/, "")
          : ""
      }`;
const adjustmentError = (message: string) => {
  if (message.includes("INVENTORY_VERSION_CHANGED"))
    return "Stock changed since this form was opened. Close and refresh inventory before reviewing another adjustment.";
  if (message.includes("INSUFFICIENT_STOCK"))
    return "The current stock is insufficient. Close and refresh inventory before reviewing another adjustment.";
  return message;
};

export default function InventoryManagementPage({
  lang = "en",
  canManage = false,
}: {
  lang?: string;
  canManage?: boolean;
}) {
  const tr = (key: string, variables: Record<string, unknown> = {}) =>
    translate(lang, key, variables);
  const state = useInventory();
  const [selected, setSelected] = useState<InventoryItem | null>(null);
  const [creating, setCreating] = useState(false);
  const [products, setProducts] = useState<any[]>([]);
  const [productId, setProductId] = useState("");
  const [quantity, setQuantity] = useState("");
  const [type, setType] = useState("ADJUSTMENT");
  const [destination, setDestination] = useState("");
  const [reason, setReason] = useState("");
  const [actionError, setActionError] = useState("");
  const [productsLoading, setProductsLoading] = useState(false);
  const productGeneration = useRef(0);
  const [busy, setBusy] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [success, setSuccess] = useState("");
  const [historyPage, setHistoryPage] = useState(1);
  const [historyHasNext, setHistoryHasNext] = useState(false);
  const historyPageSize = 25;
  const requestKey = useRef("");
  const submitting = useRef(false);
  const attempted = useRef(false);
  const [historyItem, setHistoryItem] = useState<InventoryItem | null>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [historyError, setHistoryError] = useState("");
  const [historyLoading, setHistoryLoading] = useState(false);
  const historyGeneration = useRef(0);
  useEffect(
    () => () => {
      ++historyGeneration.current;
      ++productGeneration.current;
    },
    [],
  );
  const closeForm = () => {
    if (submitting.current) return;
    ++productGeneration.current;
    setProductsLoading(false);
    setSelected(null);
    setCreating(false);
  };
  const resetForm = () => {
    requestKey.current = crypto.randomUUID();
    attempted.current = false;
    setQuantity("");
    setReason("");
    setDestination("");
    setActionError("");
    setReviewing(false);
    setSuccess("");
  };
  const create = async () => {
    const request = ++productGeneration.current;
    resetForm();
    setType("ADJUSTMENT");
    setProductId("");
    setProducts([]);
    setCreating(true);
    setProductsLoading(true);
    try {
      const result = await fetchInventoryProducts(state.branchId);
      if (request !== productGeneration.current) return;
      if (result.error) {
        setActionError(result.error.message);
        return;
      }
      if (!Array.isArray(result.data)) {
        setActionError("Invalid product response. Close and retry.");
        return;
      }
      setProducts(result.data);
      setProductId(result.data[0]?.id || "");
    } catch {
      if (request === productGeneration.current)
        setActionError("Unable to load products. Close and retry.");
    } finally {
      if (request === productGeneration.current) setProductsLoading(false);
    }
  };
  const submit = async () => {
    if (submitting.current) return;
    const units = quantityUnits(quantity);
    const balance = creating ? 0 : quantityUnits(selected?.stock_on_hand);
    const movementType = creating ? "OPENING" : type;
    if (
      !canManage ||
      ![
        "OPENING",
        "PURCHASE",
        "WASTE",
        "ADJUSTMENT",
        "RETURN",
        "TRANSFER",
      ].includes(movementType)
    ) {
      setActionError("Select an authorized adjustment type.");
      return;
    }
    if (units === null) {
      setActionError(
        "Enter a numeric quantity with up to 3 decimal places. The maximum is 99999999999.999.",
      );
      return;
    }
    if (!units) {
      setActionError("Quantity must not be zero.");
      return;
    }
    if (balance === null || balance < 0) {
      setActionError("Stock data is invalid. Close and refresh inventory.");
      return;
    }
    if (reason.trim().length < 3 || reason.trim().length > 500) {
      setActionError("Reason must contain 3 to 500 characters.");
      return;
    }
    if (
      ["OPENING", "PURCHASE", "RETURN", "TRANSFER"].includes(movementType) &&
      units <= 0
    ) {
      setActionError("This movement requires a positive quantity.");
      return;
    }
    if (movementType === "WASTE" && units >= 0) {
      setActionError("Waste requires a negative quantity.");
      return;
    }
    const projected = balance + (movementType === "TRANSFER" ? -units : units);
    if (projected < 0) {
      setActionError("Quantity exceeds stock on hand.");
      return;
    }
    if (projected > MAX_QUANTITY) {
      setActionError("Resulting stock exceeds the maximum of 99999999999.999.");
      return;
    }
    if (
      (creating && !products.some((product) => product.id === productId)) ||
      (movementType === "TRANSFER" &&
        (!state.branches.some((branch) => branch.id === destination) ||
          destination === selected?.branch_id))
    ) {
      setActionError(
        "Select a valid product and destination branch where required.",
      );
      return;
    }
    const value = units / 1000;
    if (!reviewing) {
      setActionError("");
      setReviewing(true);
      return;
    }
    attempted.current = true;
    submitting.current = true;
    setBusy(true);
    setActionError("");
    try {
      const result = creating
        ? await persistInventoryAdjustment({
            branchId: state.branchId,
            productId,
            quantityDelta: value,
            movementType: "OPENING",
            reason: reason.trim(),
            expectedVersion: 0,
            idempotencyKey: requestKey.current,
          })
        : await state.adjust(
            selected!,
            value,
            type,
            reason.trim(),
            requestKey.current,
            destination,
          );
      if (result.error) {
        setActionError(adjustmentError(result.error.message));
        return;
      }
      const payload = result.data as any;
      const saved =
        type === "TRANSFER" && !creating
          ? payload?.source?.item
          : payload?.item;
      const movement =
        type === "TRANSFER" && !creating
          ? payload?.source?.movement
          : payload?.movement;
      if (
        !saved ||
        !movement?.id ||
        saved.branch_id !== (selected?.branch_id || state.branchId) ||
        saved.product_id !== (selected?.product_id || productId) ||
        quantityUnits(saved.stock_on_hand) === null ||
        Number(saved.stock_on_hand) < 0 ||
        (type === "TRANSFER" &&
          (!payload?.destination?.item ||
            payload.destination.item.branch_id !== destination ||
            payload.destination.item.product_id !== selected?.product_id ||
            quantityUnits(payload.destination.item.stock_on_hand) === null ||
            Number(payload.destination.item.stock_on_hand) < 0))
      ) {
        setActionError(
          "The server did not return a valid adjustment confirmation. Retry the same request to avoid duplicates.",
        );
        return;
      }
      setSuccess("Stock adjustment saved.");
      setSelected(null);
      setCreating(false);
      await state.refresh();
    } catch {
      setActionError(
        "Unable to confirm the adjustment. Retry the same request to avoid duplicates.",
      );
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };
  const showHistory = async (item: InventoryItem, page = 1) => {
    const request = ++historyGeneration.current;
    setHistoryItem(item);
    setHistoryPage(page);
    setHistoryHasNext(false);
    setHistory([]);
    setHistoryError("");
    setHistoryLoading(true);
    try {
      const result = await fetchInventoryHistory(
        item.id,
        page,
        historyPageSize,
      );
      if (request !== historyGeneration.current) return;
      setHistoryLoading(false);
      if (result.error) setHistoryError(result.error.message);
      else {
        if (
          !Array.isArray(result.data) ||
          result.data.some(
            (movement) =>
              !movement?.id ||
              quantityUnits(movement.quantity_delta) === null ||
              quantityUnits(movement.balance_after) === null ||
              Number(movement.balance_after) < 0 ||
              quantityUnits(movement.balance_after)! -
                quantityUnits(movement.quantity_delta)! <
                0 ||
              !Number.isFinite(Date.parse(movement.created_at)),
          )
        ) {
          setHistoryError("Invalid stock history response. Please retry.");
          return;
        }
        setHistory((result.data || []).slice(0, historyPageSize));
        setHistoryHasNext((result.data || []).length > historyPageSize);
      }
    } catch {
      if (request === historyGeneration.current) {
        setHistoryError("Unable to load stock history. Please retry.");
        setHistoryLoading(false);
      }
    }
  };
  const closeHistory = () => {
    ++historyGeneration.current;
    setHistoryItem(null);
  };
  const exportPage = () => {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(state.rows, null, 2)], {
        type: "application/json",
      }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `inventory-${state.branchId}-page-${state.page}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="flex items-center gap-2 text-2xl font-black">
          <Boxes />
          {tr("inventory")}
        </h1>
        <div className="flex flex-wrap gap-2">
          {canManage && (
            <button
              disabled={!state.branchId || state.loading}
              onClick={() => void create()}
              className="flex items-center gap-2 rounded-lg border bg-white px-3 py-2 disabled:opacity-40"
            >
              <Plus size={17} />
              Opening Stock
            </button>
          )}
          <button
            disabled={state.loading || !state.rows.length}
            onClick={exportPage}
            className="flex items-center gap-2 rounded-lg border bg-white px-3 py-2 disabled:opacity-40"
          >
            <Download size={17} />
            Export Page
          </button>
          <button
            onClick={() => void state.refresh()}
            title={tr("refresh")}
            aria-label={tr("refresh")}
            className="rounded-lg border bg-white p-3"
          >
            <RefreshCw size={17} />
          </button>
        </div>
      </header>
      <div className="grid gap-3 border-y py-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-xs font-bold">
          {tr("branch")}
          <select
            value={state.branchId}
            onChange={(e) => state.setBranchId(e.target.value)}
            className="mt-1 w-full rounded-lg border p-2.5"
          >
            {!state.branches.length && (
              <option value="">No authorized branches</option>
            )}
            {state.branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-bold lg:col-span-2">
          {tr("search")}
          <input
            value={state.search}
            onChange={(e) => state.setSearch(e.target.value)}
            className="mt-1 w-full rounded-lg border p-2.5"
          />
        </label>
        <label className="flex items-center gap-2 self-end p-2.5 text-sm font-bold">
          <input
            type="checkbox"
            checked={state.lowStockOnly}
            onChange={(e) => state.setLowStockOnly(e.target.checked)}
          />
          {tr("lowStockOnly")}
        </label>
      </div>
      <div className="flex flex-wrap gap-3">
        <label className="text-xs font-bold">
          Sort by
          <select
            value={state.sortBy}
            onChange={(e) => state.setSortBy(e.target.value)}
            className="ml-2 rounded-lg border p-2"
          >
            <option value="priority">Low stock first</option>
            <option value="product_name">Product name</option>
            <option value="product_code">Product code</option>
            <option value="stock_on_hand">Quantity</option>
            <option value="updated_at">Last updated</option>
          </select>
        </label>
        <label className="text-xs font-bold">
          Sort direction
          <select
            disabled={state.sortBy === "priority"}
            value={state.sortDirection}
            onChange={(e) => state.setSortDirection(e.target.value)}
            className="ml-2 rounded-lg border p-2"
          >
            <option value="asc">Ascending</option>
            <option value="desc">Descending</option>
          </select>
        </label>
      </div>
      <div>
        <button
          onClick={state.resetFilters}
          className="rounded-lg border bg-white px-3 py-2 text-sm"
        >
          Reset filters
        </button>
      </div>
      {success && (
        <p role="status" className="rounded-lg bg-green-50 p-3 text-green-800">
          {success}
        </p>
      )}
      {state.error && (
        <div role="alert" className="rounded-lg bg-red-50 p-3 text-red-700">
          {state.error}
        </div>
      )}
      {state.summary && (
        <dl className="grid grid-cols-2 gap-4 border-b pb-4 sm:grid-cols-4">
          {[
            ["Stock Items", state.summary.itemCount],
            ["Total Quantity", state.summary.quantity],
            ["Cost Value", Number(state.summary.costValue).toFixed(2)],
            ["Low Stock", state.summary.lowStockCount],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-slate-500">{label}</dt>
              <dd className="text-lg font-bold">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {state.loading ? (
        <div role="status">{tr("loading")}</div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {state.rows.map((item) => {
            const out = Number(item.stock_on_hand) === 0;
            const low =
              Number(item.stock_on_hand) <= Number(item.reorder_level);
            return (
              <article
                key={item.id}
                className={`rounded-lg border bg-white p-4 ${low ? "border-amber-300" : ""}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <strong className="break-words">{item.product_name}</strong>
                    <p className="text-xs text-slate-500">
                      {item.product_code}
                    </p>
                  </div>
                  {low && (
                    <span className="flex shrink-0 items-center gap-1 text-xs font-bold text-amber-800">
                      <AlertTriangle size={12} />
                      {out ? "Out of stock" : tr("lowStock")}
                    </span>
                  )}
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div>
                    <p className="text-xs text-slate-500">{tr("onHand")}</p>
                    <p className="text-xl font-black">
                      {formatQuantity(quantityUnits(item.stock_on_hand))}{" "}
                      <small>{item.unit}</small>
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">
                      {tr("reorderLevel")}
                    </p>
                    <p className="text-xl font-black">
                      {formatQuantity(quantityUnits(item.reorder_level))}
                    </p>
                  </div>
                </div>
                <div className="mt-4 flex gap-2">
                  {canManage && (
                    <button
                      onClick={() => {
                        resetForm();
                        setSelected(item);
                        setType("ADJUSTMENT");
                      }}
                      className="flex-1 rounded-lg bg-slate-950 px-3 py-2 text-sm font-bold text-white"
                    >
                      {tr("adjustStock")}
                    </button>
                  )}
                  <button
                    onClick={() => void showHistory(item)}
                    title="Stock history"
                    aria-label={`Stock history for ${item.product_name}`}
                    className="rounded-lg border p-2"
                  >
                    <History size={18} />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
      {!state.loading && !state.error && !state.rows.length && (
        <p className="p-8 text-center text-slate-500">{tr("noInventory")}</p>
      )}
      <nav
        aria-label={tr("pagination")}
        className="flex flex-wrap justify-center gap-2"
      >
        <button
          disabled={state.loading || state.page <= 1}
          onClick={() => state.setPage(1)}
          className="rounded border px-3 py-2 disabled:opacity-40"
        >
          First
        </button>
        <button
          disabled={state.loading || state.page <= 1}
          onClick={() => state.setPage((value) => Math.max(1, value - 1))}
          className="rounded border px-3 py-2 disabled:opacity-40"
        >
          {tr("previous")}
        </button>
        <span className="order-first w-full p-2 text-center sm:order-none sm:w-auto">
          {tr("pageOf", {
            page: state.page,
            total: Math.max(1, Math.ceil(state.total / state.pageSize)),
          })}
        </span>
        <button
          disabled={state.loading || state.page * state.pageSize >= state.total}
          onClick={() => state.setPage((value) => value + 1)}
          className="rounded border px-3 py-2 disabled:opacity-40"
        >
          {tr("next")}
        </button>
        <button
          disabled={state.loading || state.page * state.pageSize >= state.total}
          onClick={() =>
            state.setPage(Math.max(1, Math.ceil(state.total / state.pageSize)))
          }
          className="rounded border px-3 py-2 disabled:opacity-40"
        >
          Last
        </button>
      </nav>
      {(selected || creating) && (
        <AccessibleDialog
          title={creating ? "Opening Stock" : tr("adjustStock")}
          onClose={closeForm}
          className="max-w-md"
        >
          <div className="flex items-start justify-between gap-3">
            <h2 aria-hidden="true" className="text-xl font-black break-words">
              {creating ? "Opening Stock" : selected?.product_name}
            </h2>
            <button
              disabled={busy}
              onClick={closeForm}
              aria-label={tr("close")}
            >
              <X />
            </button>
          </div>
          {creating ? (
            <label className="mt-4 block text-sm font-bold">
              Product
              <select
                disabled={busy || reviewing || productsLoading}
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                className="mt-1 w-full rounded-lg border p-3"
              >
                {products.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.product_name}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <label className="mt-4 block text-sm font-bold">
              {tr("movementType")}
              <select
                disabled={busy || reviewing || productsLoading}
                value={type}
                onChange={(e) => setType(e.target.value)}
                className="mt-1 w-full rounded-lg border p-3"
              >
                {["PURCHASE", "WASTE", "ADJUSTMENT", "RETURN", "TRANSFER"].map(
                  (value) => (
                    <option key={value}>{value}</option>
                  ),
                )}
              </select>
            </label>
          )}
          {type === "TRANSFER" && !creating && (
            <label className="mt-3 block text-sm font-bold">
              Destination Branch
              <select
                disabled={busy || reviewing || productsLoading}
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                className="mt-1 w-full rounded-lg border p-3"
              >
                <option value="">Select branch</option>
                {state.branches
                  .filter((branch) => branch.id !== selected?.branch_id)
                  .map((branch) => (
                    <option key={branch.id} value={branch.id}>
                      {branch.name}
                    </option>
                  ))}
              </select>
            </label>
          )}
          <label className="mt-3 block text-sm font-bold">
            {creating || type === "TRANSFER" ? "Quantity" : tr("quantityDelta")}
            <input
              disabled={busy || reviewing || productsLoading}
              autoFocus
              inputMode="decimal"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="mt-1 w-full rounded-lg border p-3"
            />
          </label>
          <label className="mt-3 block text-sm font-bold">
            {tr("reason")}
            <textarea
              disabled={busy || reviewing || productsLoading}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="mt-1 w-full rounded-lg border p-3"
            />
          </label>
          {productsLoading && (
            <p role="status" className="mt-3">
              Loading products…
            </p>
          )}
          {creating &&
            !productsLoading &&
            !busy &&
            !actionError &&
            !products.length && (
              <p role="status" className="mt-3">
                All active products already have stock records for this branch.
              </p>
            )}
          <p className="mt-2 text-xs text-slate-500">
            Use up to 3 decimal places. Waste must be negative; purchases and
            returns must be positive.
          </p>
          {reviewing && (
            <section
              aria-label="Adjustment review"
              className="mt-3 rounded-lg bg-slate-50 p-3 text-sm"
            >
              <p className="font-bold">Review stock adjustment</p>
              <p>
                {
                  state.branches.find(
                    (branch) =>
                      branch.id === (selected?.branch_id || state.branchId),
                  )?.name
                }
              </p>
              <p>
                {creating
                  ? products.find((product) => product.id === productId)
                      ?.product_name
                  : selected?.product_name}
              </p>
              <p>
                {creating ? "OPENING" : type}: {quantity}
              </p>
              <p>
                Stock: {creating ? 0 : selected?.stock_on_hand} →{" "}
                {formatQuantity(
                  (creating ? 0 : quantityUnits(selected?.stock_on_hand)!) +
                    quantityUnits(quantity)! * (type === "TRANSFER" ? -1 : 1),
                )}{" "}
                {creating ? "UNIT" : selected?.unit}
              </p>
              {type === "TRANSFER" && (
                <p>
                  Destination:{" "}
                  {
                    state.branches.find((branch) => branch.id === destination)
                      ?.name
                  }
                </p>
              )}
              <p className="break-words">{reason.trim()}</p>
            </section>
          )}
          {reviewing && !attempted.current && (
            <button
              disabled={busy}
              onClick={() => setReviewing(false)}
              className="mt-3 w-full rounded-lg border p-2"
            >
              Edit adjustment
            </button>
          )}
          {actionError && (
            <p role="alert" className="mt-2 text-sm text-red-600">
              {actionError}
            </p>
          )}
          <button
            disabled={busy || productsLoading || (creating && !productId)}
            onClick={() => void submit()}
            className="mt-4 w-full rounded-lg bg-amber-400 p-3 font-black disabled:opacity-50"
          >
            {busy
              ? tr("saving")
              : reviewing
                ? tr("confirm")
                : "Review adjustment"}
          </button>
        </AccessibleDialog>
      )}
      {historyItem && (
        <AccessibleDialog
          title="Stock History"
          onClose={closeHistory}
          className="max-w-xl"
        >
          <div className="flex justify-between gap-3">
            <h2 className="text-xl font-black">{historyItem.product_name}</h2>
            <button onClick={closeHistory} aria-label={tr("close")}>
              <X />
            </button>
          </div>
          <p className="mt-2 break-words text-sm text-slate-500">
            {historyItem.product_code} ·{" "}
            {
              state.branches.find(
                (branch) => branch.id === historyItem.branch_id,
              )?.name
            }{" "}
            · {historyItem.unit}
          </p>
          {historyError && (
            <div role="alert" className="mt-3 text-red-700">
              {historyError}
              <button
                className="ml-2 underline"
                onClick={() => void showHistory(historyItem, historyPage)}
              >
                Retry history
              </button>
            </div>
          )}
          {historyLoading ? (
            <p role="status">{tr("loading")}</p>
          ) : (
            <div className="mt-4 max-h-96 overflow-auto divide-y">
              {!historyError && !history.length && <p>No stock movements</p>}
              {history.map((movement) => (
                <div key={movement.id} className="py-3">
                  <div className="flex justify-between gap-3">
                    <strong>{movement.movement_type}</strong>
                    <span>
                      Change:{" "}
                      {formatQuantity(quantityUnits(movement.quantity_delta))}{" "}
                      {historyItem.unit}
                    </span>
                  </div>
                  <p className="text-sm">
                    Balance:{" "}
                    {formatQuantity(
                      quantityUnits(movement.balance_after)! -
                        quantityUnits(movement.quantity_delta)!,
                    )}{" "}
                    → {formatQuantity(quantityUnits(movement.balance_after))}{" "}
                    {historyItem.unit}
                  </p>
                  <p className="break-words text-sm">{movement.reason}</p>
                  {movement.created_by && (
                    <p className="break-all text-xs text-slate-500">
                      Recorded by: {movement.created_by}
                    </p>
                  )}
                  <time
                    dateTime={movement.created_at}
                    className="text-xs text-slate-500"
                  >
                    {new Date(movement.created_at).toLocaleString()}
                  </time>
                </div>
              ))}
            </div>
          )}
          <nav
            aria-label="Stock history pagination"
            className="mt-3 flex flex-wrap items-center justify-center gap-3"
          >
            <button
              disabled={historyLoading || historyPage <= 1}
              onClick={() => void showHistory(historyItem, historyPage - 1)}
            >
              Previous movements
            </button>
            <span className="order-first w-full text-center sm:order-none sm:w-auto">
              Page {historyPage}
            </span>
            <button
              disabled={historyLoading || !historyHasNext}
              onClick={() => void showHistory(historyItem, historyPage + 1)}
            >
              Next movements
            </button>
          </nav>
        </AccessibleDialog>
      )}
    </section>
  );
}
