import { useCallback, useEffect, useRef, useState } from "react";
import {
  getAdminOrders,
  getAdminPayments,
  getAuditLogs,
} from "../services/admin-operations.service";
const filterKeys = [
  "search",
  "status",
  "paymentStatus",
  "method",
  "provider",
  "diningMode",
  "dateFrom",
  "dateTo",
  "action",
  "entityType",
  "eventStatus",
] as const;
const routeFilters = () => {
  const query = (globalThis.location?.hash || "").split("?")[1] || "";
  const params = new URLSearchParams(query);
  return Object.fromEntries([
    ...filterKeys.map((key) => [key, params.get(key) || ""]),
    [
      "page",
      Number.isSafeInteger(Number(params.get("page"))) &&
      Number(params.get("page")) > 0
        ? Number(params.get("page"))
        : 1,
    ],
  ]);
};
const persistFilters = (filters: Record<string, unknown>, replace = false) => {
  const [path] = String(globalThis.location?.hash || "#admin/dashboard").split(
    "?",
  );
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (
      value !== "" &&
      value != null &&
      !(key === "page" && Number(value) === 1)
    )
      params.set(key, String(value));
  });
  const target = `${path}${params.size ? `?${params}` : ""}`;
  if (target === globalThis.location.hash) return;
  globalThis.history?.[replace ? "replaceState" : "pushState"](
    null,
    "",
    target,
  );
  globalThis.dispatchEvent(
    new CustomEvent("admin-filters-changed", { detail: { hash: target } }),
  );
};
export function useAdminOperations(kind: string) {
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [filters, setFilters] = useState<Record<string, unknown>>(routeFilters);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const generation = useRef(0);
  const settledQuery = useRef<{ kind: string; filters: Record<string, unknown> } | null>(null);
  const refresh = useCallback(async () => {
    const request = ++generation.current;
    setIsLoading(true);
    try {
      if ((kind === "orders" || kind === "payments") && filters.dateFrom && filters.dateTo && String(filters.dateFrom) > String(filters.dateTo)) {
        throw new Error("From date must be on or before To date.");
      }
      const r =
        kind === "orders"
          ? await getAdminOrders(filters)
          : kind === "payments"
            ? await getAdminPayments(filters)
            : await getAuditLogs(filters);
      if (request !== generation.current) return;
      const payload = r.data as any;
      if (kind === "payments" && !r.error && payload) {
        const lastPage = Math.max(1, Math.ceil(Number(payload.total || 0) / 25));
        if (Number(filters.page || 1) > lastPage) {
          setFilters(current => {
            if (current !== filters) return current;
            const next = { ...current, page: lastPage };
            persistFilters(next, true);
            return next;
          });
          return;
        }
      }
      settledQuery.current = { kind, filters };
      setRows(kind === "audit" ? payload || [] : payload?.rows || []);
      setTotal(
        kind === "audit" ? payload?.length || 0 : Number(payload?.total || 0),
      );
      setError(r.error?.message || "");
    } catch (cause) {
      if (request !== generation.current) return;
      settledQuery.current = { kind, filters };
      setRows([]);
      setTotal(0);
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to load records. Please try again.",
      );
    } finally {
      if (request === generation.current) setIsLoading(false);
    }
  }, [kind, filters]);
  useEffect(() => {
    const requests = generation;
    const id = setTimeout(() => void refresh(), 200);
    return () => {
      clearTimeout(id);
      requests.current++;
    };
  }, [refresh]);
  useEffect(() => {
    const sync = () => setFilters(routeFilters());
    window.addEventListener("popstate", sync);
    window.addEventListener("hashchange", sync);
    return () => {
      window.removeEventListener("popstate", sync);
      window.removeEventListener("hashchange", sync);
    };
  }, []);
  const setFilter = (key: string, value: unknown) =>
    setFilters((current) => {
      const next = {
        ...current,
        [key]: value,
        ...(key === "page" ? {} : { page: 1 }),
      };
      persistFilters(next, key === "search");
      return next;
    });
  // Hide the previous query's snapshot immediately, including the debounce.
  const matchesQuery = settledQuery.current?.kind === kind && settledQuery.current?.filters === filters;
  return {
    rows: matchesQuery ? rows : [],
    filters,
    setFilter,
    search: String(filters.search || ""),
    setSearch: (value: string) => setFilter("search", value),
    total: matchesQuery ? total : 0,
    isLoading: isLoading || !matchesQuery,
    error: matchesQuery ? error : "",
    refresh,
  };
}
