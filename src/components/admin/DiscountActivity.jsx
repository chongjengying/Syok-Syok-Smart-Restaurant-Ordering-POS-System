import React, { useCallback, useEffect, useRef, useState } from "react";
import { listDiscountActivity } from "../../services/organization.service";
import {
  parseMoneyToCents,
  formatCents,
} from "../../services/split-payment.service";
const money = (value) => `RM ${formatCents(value)}`;
export default function DiscountActivity({ initialKind = "" }) {
  const [rows, setRows] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const generation = useRef(0);
  const refresh = useCallback(async () => {
    const request = ++generation.current;
    setLoading(true);
    setError("");
    setRows([]);
    try {
      const result = await listDiscountActivity();
      if (request !== generation.current) return;
      if (result.error) throw result.error;
      if (
        !Array.isArray(result.data) ||
        result.data.some(
          (row) => !row?.id || parseMoneyToCents(row.amount) === null,
        )
      )
        throw new Error("Invalid discount activity response. Please retry.");
      setRows(result.data);
    } catch (cause) {
      if (request === generation.current)
        setError(cause.message || "Unable to load discount activity.");
    } finally {
      if (request === generation.current) setLoading(false);
    }
  }, []);
  useEffect(() => {
    const requests = generation;
    void refresh();
    return () => { requests.current++; };
  }, [refresh]);
  const visibleRows = initialKind
    ? rows.filter((row) => row.kind === initialKind)
    : rows;
  const totals = (kind) =>
    rows
      .filter((row) => row.kind === kind && row.status !== "INVALID")
      .reduce((sum, row) => sum + parseMoneyToCents(row.amount), 0);
  return (
    <section className="space-y-5">
      <div>
        <h2 className="text-xl font-black">Discount Activity</h2>
        <p className="text-sm text-slate-500">
          Promotion usage, voucher redemptions, manual discounts, and manager
          overrides.
        </p>
        <p className="text-xs text-slate-500">
          Latest 100 adjustments. Totals cover the loaded records.
        </p>
      </div>
      {error && (
        <p
          role="alert"
          className="rounded-lg bg-red-50 p-3 text-sm text-red-700"
        >
          {error}
          <button onClick={() => void refresh()} className="ml-3 underline">
            Retry
          </button>
        </p>
      )}
      {loading ? (
        <p role="status">Loading discount activity…</p>
      ) : (
        !error && (
          <>
            <div className="grid gap-3 md:grid-cols-4">
              {[
                ["Promotion Usage", "PROMOTION"],
                ["Voucher Redemption", "VOUCHER"],
                ["Manual Discounts", "MANUAL"],
                ["Manager Overrides", "OVERRIDE"],
              ].map(([label, kind]) => (
                <div key={kind} className="rounded-xl border bg-white p-4">
                  <p className="text-xs font-bold uppercase text-slate-500">
                    {label}
                  </p>
                  <strong className="mt-2 block text-2xl">
                    {money(totals(kind))}
                  </strong>
                  <span className="text-xs text-slate-500">
                    {rows.filter((row) => row.kind === kind).length} records
                  </span>
                </div>
              ))}
            </div>
            <div className="overflow-x-auto rounded-xl border bg-white">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    {[
                      "Time",
                      "Type",
                      "Discount",
                      "Order",
                      "Amount",
                      "Status",
                    ].map((label) => (
                      <th key={label} className="p-3">
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {visibleRows.map((row) => (
                    <tr className="border-t" key={row.id}>
                      <td className="p-3 text-xs">
                        {new Date(row.created_at).toLocaleString()}
                      </td>
                      <td className="p-3">{row.kind}</td>
                      <td className="p-3 font-semibold">{row.label}</td>
                      <td className="p-3">{row.order?.order_number || "—"}</td>
                      <td className="p-3">
                        -{money(parseMoneyToCents(row.amount))}
                      </td>
                      <td className="p-3">{row.status}</td>
                    </tr>
                  ))}
                  {!visibleRows.length && (
                    <tr>
                      <td
                        colSpan="6"
                        className="p-10 text-center text-slate-500"
                      >
                        No discount activity yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )
      )}
    </section>
  );
}
