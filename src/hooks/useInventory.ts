import { useCallback, useEffect, useRef, useState } from "react";
import {
  fetchInventory,
  fetchInventoryBranches,
  fetchInventoryReport,
  persistInventoryAdjustment,
  persistInventoryTransfer,
} from "../repositories/inventory.repository";
import type { BranchOption, InventoryItem } from "../types/inventory";

export function useInventory() {
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [branchId, setBranchId] = useState("");
  const [rows, setRows] = useState<InventoryItem[]>([]);
  const [search, setSearch] = useState("");
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [sortBy, setSortBy] = useState("priority");
  const [sortDirection, setSortDirection] = useState("asc");
  const [branchesLoading, setBranchesLoading] = useState(true);
  const [branchRetry, setBranchRetry] = useState(0);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const generation = useRef(0);
  const invalidate = useCallback(() => {
    generation.current += 1;
  }, []);
  const pageSize = 25;
  useEffect(() => {
    let cancelled = false;
    setBranchesLoading(true);
    setLoading(true);
    setError("");
    void fetchInventoryBranches()
      .then((result) => {
        if (cancelled) return;
        if (result.error) {
          setError(result.error.message);
          setLoading(false);
          return;
        }
        if (
          !Array.isArray(result.data) ||
          result.data.some(
            (branch) =>
              typeof branch?.id !== "string" ||
              typeof branch?.name !== "string",
          )
        ) {
          setError("Invalid branch response. Please retry.");
          setLoading(false);
          return;
        }
        const next = result.data;
        setBranches(next);
        setBranchId(next[0]?.id || "");
        if (!next.length) setLoading(false);
      })
      .catch(() => {
        if (!cancelled) {
          setError("Unable to load branches. Please retry.");
          setLoading(false);
        }
      })
      .finally(() => {
        if (!cancelled) setBranchesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [branchRetry]);
  const refresh = useCallback(async () => {
    const request = ++generation.current;
    setRows([]);
    setTotal(0);
    setSummary(null);
    if (!branchId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [result, report] = await Promise.all([
        fetchInventory(
          branchId,
          search,
          lowStockOnly,
          page,
          pageSize,
          sortBy,
          sortDirection,
        ),
        fetchInventoryReport(branchId),
      ]);
      if (request !== generation.current) return;
      setLoading(false);
      if (result.error || report.error || !result.data) {
        setError(
          result.error?.message ||
            report.error?.message ||
            "Unable to load inventory.",
        );
        return;
      }
      if (
        !Array.isArray(result.data.rows) ||
        !Number.isSafeInteger(Number(result.data.total)) ||
        Number(result.data.total) < result.data.rows.length ||
        result.data.rows.some(
          (item) =>
            !item?.id ||
            item.branch_id !== branchId ||
            !item.product_id ||
            typeof item.product_name !== "string" ||
            !item.product_name.trim() ||
            typeof item.unit !== "string" ||
            !item.unit.trim() ||
            item.version == null ||
            !Number.isSafeInteger(Number(item.version)) ||
            Number(item.version) < 0 ||
            item.stock_on_hand == null ||
            !Number.isFinite(Number(item.stock_on_hand)) ||
            Number(item.stock_on_hand) < 0 ||
            Number(item.stock_on_hand) > 99999999999.999 ||
            item.reorder_level == null ||
            !Number.isFinite(Number(item.reorder_level)),
        ) ||
        new Set(result.data.rows.map((item) => item.id)).size !==
          result.data.rows.length
      ) {
        setError(
          "Invalid inventory response. No stock data can be displayed. Please retry.",
        );
        return;
      }
      const reportData = report.data as any;
      if (
        !reportData ||
        ["itemCount", "quantity", "costValue", "lowStockCount"].some(
          (key) =>
            reportData[key] == null ||
            !Number.isFinite(Number(reportData[key])),
        )
      ) {
        setError("Invalid inventory summary response. Please retry.");
        return;
      }
      const lastPage = Math.max(
        1,
        Math.ceil(Number(result.data.total || 0) / pageSize),
      );
      if (page > lastPage) {
        setPage(lastPage);
        return;
      }
      setRows(result.data.rows);
      setTotal(Number(result.data.total || 0));
      setSummary(report.data);
      setError("");
    } catch {
      if (request === generation.current) {
        setError("Unable to load inventory. Please retry.");
        setLoading(false);
      }
    }
  }, [branchId, search, lowStockOnly, page, sortBy, sortDirection]);
  useEffect(() => {
    ++generation.current;
    setRows([]);
    setTotal(0);
    setSummary(null);
    setLoading(Boolean(branchId));
    const timer = setTimeout(() => void refresh(), 200);
    return () => {
      clearTimeout(timer);
      invalidate();
    };
  }, [refresh, branchId, invalidate]);
  const adjust = async (
    item: InventoryItem,
    quantityDelta: number,
    movementType: string,
    reason: string,
    idempotencyKey: string,
    destinationBranchId = "",
  ) => {
    const result =
      movementType === "TRANSFER"
        ? await persistInventoryTransfer({
            sourceBranchId: item.branch_id,
            destinationBranchId,
            productId: item.product_id,
            quantity: quantityDelta,
            reason,
            idempotencyKey,
          })
        : await persistInventoryAdjustment({
            branchId: item.branch_id,
            productId: item.product_id,
            quantityDelta,
            movementType,
            reason,
            expectedVersion: item.version,
            idempotencyKey,
          });
    return result;
  };
  return {
    resetFilters: () => {
      setSearch("");
      setLowStockOnly(false);
      setBranchId(branches[0]?.id || "");
      setSortBy("priority");
      setSortDirection("asc");
      setPage(1);
    },
    branches,
    branchId,
    setBranchId: (value: string) => {
      setBranchId(value);
      setPage(1);
    },
    rows,
    search,
    setSearch: (value: string) => {
      setSearch(value);
      setPage(1);
    },
    lowStockOnly,
    setLowStockOnly: (value: boolean) => {
      setLowStockOnly(value);
      setPage(1);
    },
    sortBy,
    setSortBy: (value: string) => {
      setSortBy(value);
      if (value === "priority") setSortDirection("asc");
      setPage(1);
    },
    sortDirection,
    setSortDirection: (value: string) => {
      setSortDirection(value);
      setPage(1);
    },
    page,
    setPage,
    pageSize,
    total,
    summary,
    loading: loading || branchesLoading,
    error,
    refresh: () =>
      branches.length ? refresh() : setBranchRetry((value) => value + 1),
    adjust,
  };
}
