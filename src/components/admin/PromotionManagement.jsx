import { useCallback, useEffect, useRef, useState } from "react";
import { parseMoneyToCents } from "../../services/split-payment.service";
import AccessibleDialog from "./AccessibleDialog";
import { toLocalDateTimeInput } from "../../shared/dateTimeInput";
import { usePosMoney } from "../../hooks/usePosMoney";
import {
  deletePromotion,
  listPromotions,
  savePromotion,
  setPromotionStatus,
  fetchPromotionChoices,
} from "../../features/vouchers/promotionRepository";
const types = {
  PERCENTAGE_DISCOUNT: "Order percentage",
  FIXED_AMOUNT_DISCOUNT: "Order fixed amount",
  ITEM_PERCENTAGE_DISCOUNT: "Product percentage",
  ITEM_FIXED_DISCOUNT: "Product fixed amount",
  CATEGORY_PERCENTAGE_DISCOUNT: "Category percentage",
  BUY_X_GET_Y: "Buy X, get Y free",
  MINIMUM_SPEND_DISCOUNT: "Minimum-spend discount",
  HAPPY_HOUR: "Happy hour percentage",
};
const blank = () => ({
  name: "",
  customer_description: "",
  promotion_type: "PERCENTAGE_DISCOUNT",
  discount_value: 0,
  minimum_spend: 0,
  minimum_quantity: 0,
  max_discount: "",
  priority: 0,
  status: "DRAFT",
  starts_at: "",
  ends_at: "",
  start_time: "",
  end_time: "",
  days_of_week: [],
  order_type: "",
  branch_id: "",
  usage_limit: "",
  stackable_with_promotions: false,
  stackable_with_vouchers: false,
  stackable_with_manual_discount: false,
  exclusive: false,
  targets: [],
});
const control = "block w-full rounded border p-2";
export default function PromotionManagement({
  canManage = false,
  initialStatus = "",
  initialCreate = false,
}) {
  const { money } = usePosMoney();
  const [rows, setRows] = useState([]),
    [form, setForm] = useState(null),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [search, setSearch] = useState(""),
    [status, setStatus] = useState(initialStatus),
    [choices, setChoices] = useState({
      products: [],
      categories: [],
      branches: [],
    });
  const pending = useRef(false);
  const generation = useRef(0);
  const deviceZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const dateLabel = (value) =>
    value
      ? new Date(value).toLocaleString("en-MY", { timeZone: deviceZone })
      : "No limit";
  const validity = (row) =>
    row.ends_at && Date.now() >= Date.parse(row.ends_at)
      ? "Expired"
      : row.starts_at && Date.now() < Date.parse(row.starts_at)
        ? "Not started"
        : "Within configured dates";
  const refresh = useCallback(async () => {
    const request = ++generation.current;
    setLoading(true);
    setError("");
    setRows([]);
    try {
      const [r, c] = await Promise.all([
        listPromotions(),
        canManage
          ? fetchPromotionChoices()
          : Promise.resolve({
              data: { products: [], categories: [], branches: [] },
            }),
      ]);
      if (request !== generation.current) return;
      if (r.error || c.error) throw r.error || c.error;
      if (
        !Array.isArray(r.data) ||
        r.data.some(
          (row) =>
            !row?.id ||
            typeof row.name !== "string" ||
            !types[row.promotion_type] ||
            parseMoneyToCents(row.discount_value) === null,
        ) ||
        !c.data ||
        ["products", "categories", "branches"].some(
          (key) => !Array.isArray(c.data[key]),
        )
      )
        throw new Error("Invalid promotion response. Please retry.");
      setRows(r.data);
      setChoices(c.data);
    } catch (e) {
      if (request === generation.current)
        setError(e.message || "Unable to load promotions.");
    } finally {
      if (request === generation.current) setLoading(false);
    }
  }, [canManage]);
  useEffect(() => {
    const requests = generation;
    void refresh();
    return () => { requests.current++; };
  }, [refresh]);
  useEffect(() => {
    setStatus(initialStatus);
  }, [initialStatus]);
  useEffect(() => {
    if (initialCreate && canManage) setForm(blank());
  }, [initialCreate, canManage]);
  const act = async (fn, success) => {
    if (pending.current || !canManage) return;
    pending.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const r = await fn();
      if (r.error) throw r.error;
      if (
        !r.data ||
        typeof r.data !== "object" ||
        (!r.data.id && !["ARCHIVED", "DELETED"].includes(r.data.action))
      )
        throw new Error(
          "The server did not confirm this change. Refresh before retrying.",
        );
      setMessage(typeof success === "function" ? success(r.data) : success);
      await refresh();
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  const submit = async (e) => {
    e.preventDefault();
    if (!canManage || pending.current) return;
    if (!form.name.trim() || form.name.trim().length > 120) {
      setError("Enter a promotion name of 1 to 120 characters.");
      return;
    }
    const percentage =
      form.promotion_type.includes("PERCENTAGE") ||
      form.promotion_type === "HAPPY_HOUR";
    if (!types[form.promotion_type]) {
      setError("Select a valid discount rule.");
      return;
    }
    const discount = parseMoneyToCents(form.discount_value);
    if (
      form.promotion_type !== "BUY_X_GET_Y" &&
      (discount === null || discount > (percentage ? 10000 : 999999999999))
    ) {
      setError(
        percentage
          ? "Enter a percentage from 0 to 100 with up to 2 decimal places."
          : "Enter a non-negative RM amount with up to 2 decimal places, at most 9999999999.99.",
      );
      return;
    }
    for (const key of ["minimum_spend", "max_discount"]) {
      if (
        form[key] !== "" &&
        form[key] != null &&
        (parseMoneyToCents(form[key]) === null ||
          parseMoneyToCents(form[key]) > 999999999999)
      ) {
        setError(
          "Spend and discount caps must be non-negative amounts with up to 2 decimal places, at most 9999999999.99.",
        );
        return;
      }
    }
    for (const key of ["minimum_quantity", "priority", "usage_limit"]) {
      if (
        form[key] !== "" &&
        form[key] != null &&
        (!/^\d+$/.test(String(form[key])) ||
          Number(form[key]) > 2147483647 ||
          (key === "usage_limit" && Number(form[key]) < 1))
      ) {
        setError("Enter valid whole quantities, priority and usage limits.");
        return;
      }
    }
    const starts = form.starts_at ? new Date(form.starts_at) : null;
    const ends = form.ends_at ? new Date(form.ends_at) : null;
    if (
      (starts && !Number.isFinite(starts.getTime())) ||
      (ends && !Number.isFinite(ends.getTime()))
    ) {
      setError("Enter valid start and end dates.");
      return;
    }
    if (starts && ends && starts >= ends) {
      setError("The end date/time must be after the start date/time.");
      return;
    }
    if (form.start_time && form.end_time && form.start_time >= form.end_time) {
      setError("The daily end time must be after the daily start time.");
      return;
    }
    const payload = {
      ...form,
      name: form.name.trim(),
      discount_value:
        form.promotion_type === "BUY_X_GET_Y" ? 0 : form.discount_value,
      minimum_spend: form.minimum_spend === "" ? 0 : form.minimum_spend,
      minimum_quantity:
        form.minimum_quantity === "" ? 0 : form.minimum_quantity,
      priority: form.priority === "" ? 0 : form.priority,
      starts_at: starts?.toISOString() || null,
      ends_at: ends?.toISOString() || null,
    };
    if (await act(() => savePromotion(payload), "Promotion saved."))
      setForm(null);
  };
  const field = (key, label, props = {}) => (
    <label>
      {label}
      <input
        className={control}
        value={form[key] ?? ""}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })}
        {...props}
      />
    </label>
  );
  const target = (kind, label, list) => {
    const current = form.targets.find((t) => t.target_type === kind) || {
      target_type: kind,
      required_quantity: 1,
    };
    const idKey = kind === "CATEGORY" ? "category_id" : "product_id";
    const update = (patch) =>
      setForm({
        ...form,
        targets: [
          ...form.targets.filter((t) => t.target_type !== kind),
          { ...current, ...patch },
        ],
      });
    return (
      <fieldset className="grid gap-2 rounded border p-3">
        <legend>{label}</legend>
        <label>
          {label} selection
          <select
            aria-label={`${label} selection`}
            required
            value={current[idKey] || ""}
            onChange={(e) => update({ [idKey]: e.target.value })}
            className={control}
          >
            <option value="">Select…</option>
            {list.map((x) => (
              <option key={x.id} value={x.id}>
                {x.product_name || x.name}
              </option>
            ))}
          </select>
        </label>
        {["BUY_PRODUCT", "GET_PRODUCT"].includes(kind) && (
          <label>
            Quantity
            <input
              required
              min="1"
              max="100"
              step="1"
              type="number"
              value={current.required_quantity}
              onChange={(e) =>
                update({ required_quantity: Number(e.target.value) })
              }
              className={control}
            />
          </label>
        )}
      </fieldset>
    );
  };
  const visible = rows.filter(
    (r) =>
      (!status || r.status === status) &&
      `${r.name} ${r.customer_description || ""}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  return (
    <section className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold">Promotions</h2>
        {canManage && (
          <button
            disabled={loading || busy}
            onClick={() => {
              setError("");
              setForm(blank());
            }}
            className="rounded bg-slate-900 px-4 py-3 text-white"
          >
            Create promotion
          </button>
        )}
      </header>
      {error && !form && (
        <p role="alert" className="text-red-700">
          {error}
          <button onClick={refresh} className="ml-3 underline">
            Retry
          </button>
        </p>
      )}
      {message && <p role="status">{message}</p>}
      <div className="flex flex-wrap gap-3">
        <label>
          Search promotions
          <input
            className={control}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <label>
          Status
          <select
            className={control}
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">All</option>
            {[
              "DRAFT",
              "SCHEDULED",
              "ACTIVE",
              "DISABLED",
              "ARCHIVED",
              "EXPIRED",
            ].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
      </div>
      {loading ? (
        <p role="status">Loading promotions…</p>
      ) : error && !form ? null : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr>
                {[
                  "Promotion",
                  "Rule",
                  "Discount",
                  "Validity",
                  "Status",
                  ...(canManage ? ["Actions"] : []),
                ].map((h) => (
                  <th className="p-3" key={h}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => (
                <tr key={r.id} className="border-t">
                  <td className="p-3">
                    <strong>{r.name}</strong>
                    <p className="mt-1 text-xs text-slate-500">
                      {r.customer_description || r.description || ""}
                    </p>
                  </td>
                  <td className="p-3">{types[r.promotion_type]}</td>
                  <td className="p-3">
                    {r.promotion_type === "BUY_X_GET_Y"
                      ? "Free eligible units"
                      : r.promotion_type.includes("PERCENTAGE") ||
                          r.promotion_type === "HAPPY_HOUR"
                        ? `${Number(r.discount_value)}%`
                        : money(r.discount_value)}
                  </td>
                  <td className="p-3 text-xs">
                    <p>Starts: {dateLabel(r.starts_at)}</p>
                    <p>Ends: {dateLabel(r.ends_at)}</p>
                    <p>{validity(r)}</p>
                    <p>{deviceZone}</p>
                  </td>
                  <td className="p-3">{r.status}</td>
                  {canManage && (
                    <td className="p-3">
                      <div className="flex flex-wrap gap-2">
                        <button
                          disabled={busy}
                          onClick={() => {
                            setError("");
                            setForm({
                              ...blank(),
                              ...r,
                              days_of_week: r.days_of_week || [],
                              targets: r.targets || [],
                            });
                          }}
                          className="rounded border p-2"
                        >
                          Edit
                        </button>
                        <button
                          disabled={busy}
                          onClick={() =>
                            void act(
                              () =>
                                setPromotionStatus(
                                  r.id,
                                  r.status === "ACTIVE" ? "DISABLED" : "ACTIVE",
                                  r.updated_at,
                                ),
                              r.status === "ACTIVE"
                                ? "Promotion disabled."
                                : "Promotion enabled.",
                            )
                          }
                          className="rounded border p-2"
                        >
                          {r.status === "ACTIVE" ? "Disable" : "Enable"}
                        </button>
                        <button
                          disabled={busy}
                          onClick={() => {
                            if (
                              window.confirm(
                                `Archive or delete "${r.name}"? Unused promotions are deleted; used promotions are archived and historical discounts are retained.`,
                              )
                            )
                              void act(
                                () => deletePromotion(r.id),
                                (result) =>
                                  result.message ||
                                  (result.action === "DELETED"
                                    ? "Promotion deleted."
                                    : "Promotion archived."),
                              );
                          }}
                          className="rounded border p-2"
                        >
                          Archive
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {!visible.length && (
            <p className="p-6">No promotions match these filters.</p>
          )}
        </div>
      )}
      {form && canManage && (
        <AccessibleDialog
          title={form.id ? "Edit promotion" : "Create promotion"}
          onClose={() => {
            if (!busy) setForm(null);
          }}
        >
          <form onSubmit={submit} className="grid gap-4">
            <h3 className="text-xl font-bold">
              {form.id ? "Edit promotion" : "Create promotion"}
            </h3>
            {error && (
              <p role="alert" className="text-red-700">
                {error}
              </p>
            )}
            <fieldset disabled={busy} className="grid gap-3">
              {field("name", "Name", { required: true, maxLength: 120 })}
              {field("customer_description", "Customer description")}
              <label>
                Rule
                <select
                  aria-label="Rule"
                  className={control}
                  value={form.promotion_type}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      promotion_type: e.target.value,
                      discount_value: e.target.value === "BUY_X_GET_Y" ? 0 : "",
                      max_discount: "",
                      targets: [],
                    })
                  }
                >
                  {Object.entries(types).map(([v, label]) => (
                    <option key={v} value={v}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              {form.promotion_type.startsWith("ITEM_") &&
                target("PRODUCT", "Product", choices.products)}
              {form.promotion_type === "CATEGORY_PERCENTAGE_DISCOUNT" &&
                target("CATEGORY", "Category", choices.categories)}
              {form.promotion_type === "BUY_X_GET_Y" ? (
                <>
                  <p>
                    Customers must add both buy and free items. The cheapest
                    eligible get-items are free. With the same product, buy and
                    free quantities are counted separately.
                  </p>
                  {target("BUY_PRODUCT", "Buy product", choices.products)}
                  {target("GET_PRODUCT", "Free product", choices.products)}
                </>
              ) : (
                field("discount_value", "Discount", {
                  required: true,
                  type: "number",
                  min: 0,
                  step: "0.01",
                  max:
                    form.promotion_type.includes("PERCENTAGE") ||
                    form.promotion_type === "HAPPY_HOUR"
                      ? 100
                      : undefined,
                })
              )}
              <p className="text-xs text-slate-500">
                Percentage discounts use the eligible subtotal. Fixed discounts
                are capped by that subtotal. Final totals are calculated by the
                server.
              </p>
              <p className="text-xs text-slate-500">
                Start/end dates use your device timezone: {deviceZone}. Daily
                times and days use the outlet timezone. The end time is
                exclusive.
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                {field("minimum_spend", "Minimum spend", {
                  type: "number",
                  min: 0,
                  step: "0.01",
                })}
                {field("max_discount", "Maximum discount", {
                  type: "number",
                  min: 0,
                  step: "0.01",
                })}
                {field("minimum_quantity", "Minimum item quantity", {
                  type: "number",
                  min: 0,
                  step: 1,
                })}
                {field("usage_limit", "Usage limit", {
                  type: "number",
                  min: 1,
                  step: 1,
                })}
                {[
                  ["starts_at", "Starts"],
                  ["ends_at", "Ends"],
                ].map(([key, label]) => (
                  <label key={key}>
                    {label}
                    <input
                      className={control}
                      type="datetime-local"
                      step="any"
                      value={toLocalDateTimeInput(form[key])}
                      onChange={(e) =>
                        setForm({ ...form, [key]: e.target.value })
                      }
                    />
                  </label>
                ))}
                {field("start_time", "Daily start time", {
                  type: "time",
                  step: 1,
                })}
                {field("end_time", "Daily end time", { type: "time", step: 1 })}
              </div>
              <fieldset>
                <legend>Days (none means every day)</legend>
                <div className="flex flex-wrap gap-3">
                  {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(
                    (d, i) => (
                      <label key={d}>
                        <input
                          type="checkbox"
                          checked={form.days_of_week.includes(i)}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              days_of_week: e.target.checked
                                ? [...form.days_of_week, i]
                                : form.days_of_week.filter((n) => n !== i),
                            })
                          }
                        />{" "}
                        {d}
                      </label>
                    ),
                  )}
                </div>
              </fieldset>
              <label>
                Outlet
                <select
                  aria-label="Outlet"
                  className={control}
                  value={form.branch_id || ""}
                  onChange={(e) =>
                    setForm({ ...form, branch_id: e.target.value })
                  }
                >
                  <option value="">All authorized company outlets</option>
                  {choices.branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Order type
                <select
                  aria-label="Order type"
                  className={control}
                  value={form.order_type || ""}
                  onChange={(e) =>
                    setForm({ ...form, order_type: e.target.value })
                  }
                >
                  <option value="">All</option>
                  <option value="DINE_IN">Dine-in</option>
                  <option value="TAKEAWAY">Takeaway</option>
                </select>
              </label>
              {field("priority", "Priority", {
                type: "number",
                min: 0,
                step: 1,
              })}
              <label>
                Publication status
                <select
                  aria-label="Publication status"
                  className={control}
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                >
                  {[
                    "DRAFT",
                    "ACTIVE",
                    "DISABLED",
                    "ARCHIVED",
                    "SCHEDULED",
                    "EXPIRED",
                  ].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              {[
                ["stackable_with_promotions", "Stack with promotions"],
                ["stackable_with_vouchers", "Stack with vouchers"],
                [
                  "stackable_with_manual_discount",
                  "Stack with manual discounts",
                ],
                ["exclusive", "Exclusive"],
              ].map(([key, label]) => (
                <label key={key}>
                  <input
                    type="checkbox"
                    checked={Boolean(form[key])}
                    onChange={(e) =>
                      setForm({ ...form, [key]: e.target.checked })
                    }
                  />{" "}
                  {label}
                </label>
              ))}
            </fieldset>
            <div className="flex gap-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => setForm(null)}
                className="rounded border px-4 py-3"
              >
                Cancel
              </button>
              <button
                disabled={busy}
                className="rounded bg-slate-900 px-4 py-3 text-white"
              >
                {busy ? "Saving…" : "Save promotion"}
              </button>
            </div>
          </form>
        </AccessibleDialog>
      )}
    </section>
  );
}
