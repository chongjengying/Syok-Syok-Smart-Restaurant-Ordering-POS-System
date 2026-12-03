import { supabase } from "../infrastructure/supabase/client";
import type { ApiResult } from "../types/api";
import type { BranchOption, InventoryPage } from "../types/inventory";
export const fetchInventory = (
  branchId: string,
  search: string,
  lowStockOnly: boolean,
  page: number,
  pageSize: number,
  sortBy: string = "priority",
  sortDirection: string = "asc",
) =>
  supabase.rpc("list_inventory", {
    p_branch_id: branchId,
    p_search: search || null,
    p_low_stock_only: lowStockOnly,
    p_limit: pageSize,
    p_offset: (page - 1) * pageSize,
    p_sort_by: sortBy,
    p_sort_direction: sortDirection,
  }) as unknown as Promise<ApiResult<InventoryPage>>;
export const fetchInventoryBranches = () =>
  supabase.rpc("list_inventory_branches") as unknown as Promise<
    ApiResult<BranchOption[]>
  >;
export const fetchInventoryHistory = (
  inventoryId: string,
  page: number = 1,
  pageSize: number = 25,
) =>
  supabase.rpc("get_inventory_history", {
    p_inventory_id: inventoryId,
    p_limit: pageSize + 1,
    p_offset: (page - 1) * pageSize,
  });
export const fetchInventoryReport = (branchId: string) =>
  supabase.rpc("get_inventory_report", { p_branch_id: branchId });
export const fetchInventoryProducts = (branchId: string) =>
  supabase.rpc("list_inventory_products", { p_branch_id: branchId });
export const persistRefundStockReturn = (input: {
  refundItemId: string;
  quantity: number;
  reason: string;
  idempotencyKey: string;
}) =>
  supabase.rpc("return_refund_stock", {
    p_refund_item_id: input.refundItemId,
    p_quantity: input.quantity,
    p_reason: input.reason,
    p_idempotency_key: input.idempotencyKey,
  });
export const persistInventoryTransfer = (input: {
  sourceBranchId: string;
  destinationBranchId: string;
  productId: string;
  quantity: number;
  reason: string;
  idempotencyKey: string;
}) =>
  supabase.rpc("transfer_inventory", {
    p_source_branch: input.sourceBranchId,
    p_destination_branch: input.destinationBranchId,
    p_product: input.productId,
    p_quantity: input.quantity,
    p_reason: input.reason,
    p_idempotency_key: input.idempotencyKey,
  });
export const persistInventoryAdjustment = (input: {
  branchId: string;
  productId: string;
  quantityDelta: number;
  movementType: string;
  reason: string;
  expectedVersion: number;
  idempotencyKey: string;
}) =>
  supabase.rpc("adjust_inventory", {
    p_branch_id: input.branchId,
    p_product_id: input.productId,
    p_quantity_delta: input.quantityDelta,
    p_movement_type: input.movementType,
    p_reason: input.reason,
    p_idempotency_key: input.idempotencyKey,
    p_expected_version: input.expectedVersion,
  }) as unknown as Promise<ApiResult<Record<string, unknown>>>;
