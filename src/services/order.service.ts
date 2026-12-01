import {
  appendOrderItems as appendPersistedOrderItems,
  approveOrderVoid,
  fetchOrderVoidApprovers,
  cancelPersistedOrder,
  createOrderBillSplit as createPersistedOrderBillSplit,
  fetchOrder,
  fetchOrderBills,
  fetchUnpaidOrders,
  insertOrder,
  insertOrderDraft,
  replaceOrderDraftItems,
  reopenPersistedOrder,
  submitOrderDraft,
  subscribeToOrderChanges,
  updateTakeawayPackaging,
  voidPersistedSubmittedOrderItem,
  type PersistedOrderInput,
} from '../repositories/order.repository';
import type { ApiResult, RequestOptions } from '../types/api';
import type { CreateOrderInput, Order, OrderItemRecord, OrderRecord } from '../types/order';

const paymentMethods = new Set(['CASH', 'CARD', 'QR', 'EWALLET']);
const diningModes = new Set(['dine-in', 'takeaway']);

function buildOrderItems(cart: CreateOrderInput['cart']): PersistedOrderInput['items'] {
  if (!Array.isArray(cart) || cart.length === 0) throw new Error('The cart is empty.');
  return cart.map((item, index) => {
    const productId = item.dish?.id;
    if (!productId) throw new Error(`Cart item ${index + 1} has no product ID.`);
    if (item.dish?.isActive !== true || item.dish?.isAvailable !== true) {
      throw new Error(`Cart item ${index + 1} is unavailable.`);
    }
    if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 99) {
      throw new Error(`Cart item ${index + 1} has an invalid quantity.`);
    }
    return {
      orderItemId: typeof item.orderItemId === 'string' ? item.orderItemId : null,
      productId,
      quantity: item.quantity,
      optionIds: (item.selectedOptions || []).map((option) => option.id),
      specialRequest: String(item.specialRequest || '').trim().slice(0, 1000),
      serviceMode: item.serviceMode || 'DINE_IN',
    };
  });
}

function buildCreateOrderInput(input: CreateOrderInput): PersistedOrderInput {
  const { cart, paymentMethod, diningMode, tableId, idempotencyKey } = input;
  const method = String(paymentMethod || '').toUpperCase();
  if (!paymentMethods.has(method)) throw new Error('The selected payment method is unsupported.');
  if (!diningModes.has(diningMode)) throw new Error('The dining mode is invalid.');
  if (diningMode === 'dine-in' && !tableId) {
    throw new Error('Select an available table before checkout.');
  }

  return {
    items: buildOrderItems(cart),
    paymentMethod: method,
    diningMode,
    tableId: diningMode === 'dine-in' ? tableId || null : null,
    idempotencyKey: idempotencyKey || null,
  };
}

export function addItemsToOrder(
  orderId: string,
  cart: CreateOrderInput['cart'],
  idempotencyKey = crypto.randomUUID(),
): Promise<ApiResult<OrderRecord>> {
  try {
    if (!orderId) throw new Error('Order ID is required.');
    return appendPersistedOrderItems(orderId, {
      items: buildOrderItems(cart),
      idempotencyKey,
    });
  } catch (error) {
    return Promise.resolve({
      data: null,
      error: error instanceof Error ? error : new Error('Unable to add items to the order.'),
    });
  }
}

type BatchIdentity = { batchNo: number; batchNumber: string };

function mapOrderItem(item: OrderItemRecord, batchIdentities = new Map<string, BatchIdentity>()): Order['items'][number] {
  const batch = item.batch_id ? batchIdentities.get(item.batch_id) : undefined;
  return {
    id: item.id,
    productId: item.product_id,
    name: item.product_name_snapshot,
    quantity: item.quantity,
    unitPrice: Number(item.unit_price || 0),
    subtotal: Number(item.subtotal || 0),
    productCode: item.product_code_snapshot || '',
    baseUnitPrice: Number(item.base_unit_price ?? item.unit_price ?? 0),
    modifierTotal: Number(item.modifier_total || 0),
    grossAmount: Number(item.gross_amount ?? item.subtotal ?? 0),
    discountAmount: Number(item.discount_amount || 0),
    taxName: item.tax_name_snapshot || 'Tax',
    taxRate: Number(item.tax_rate || 0),
    taxMode: item.tax_mode_snapshot || 'EXCLUSIVE',
    taxAmount: Number(item.tax_amount || 0),
    serviceChargeRate: Number(item.service_charge_rate || 0),
    serviceChargeAmount: Number(item.service_charge_amount || 0),
    lineTotal: Number(item.line_total ?? item.subtotal ?? 0),
    pricingSource: item.pricing_source || '',
    priceSnapshotAt: item.price_snapshot_at || null,
    specialRequest: item.special_request || '',
    batchId: item.batch_id || null,
    batchNo: batch?.batchNo || null,
    batchNumber: batch?.batchNumber || null,
    sentAt: item.sent_at || null,
    serviceMode: item.service_mode || 'DINE_IN',
    itemStatus: item.item_status || 'SUBMITTED',
    options: (item.order_item_options || []).map((option) => ({
      id: option.product_option_id || option.id,
      groupId: option.product_option_group_id || null,
      name: option.option_name,
      groupName: option.option_group_name,
      priceAdjustment: Number(option.price_adjustment || 0),
      unitPrice: Number(option.unit_price ?? option.price_adjustment ?? 0),
      quantity: Number(option.quantity || item.quantity || 1),
      totalPrice: Number(option.total_price ?? Number(option.price_adjustment || 0) * item.quantity),
    })),
  };
}

export function createOrderDraft(diningMode: 'dine-in' | 'takeaway', tableId: string | null, idempotencyKey: string) {
  return insertOrderDraft({ diningMode, tableId: diningMode === 'dine-in' ? tableId : null, idempotencyKey });
}

export function saveOrderDraftItems(orderId: string, cart: CreateOrderInput['cart'], expectedVersion: number) {
  try {
    const items = cart.length ? buildOrderItems(cart) : [];
    return replaceOrderDraftItems(orderId, items, expectedVersion);
  } catch (error) {
    return Promise.resolve({ data: null, error: error instanceof Error ? error : new Error('Unable to save draft items.') });
  }
}

export function submitOrder(orderId: string, idempotencyKey: string) {
  return submitOrderDraft(orderId, idempotencyKey);
}

export function voidSubmittedOrderItem(orderId: string, orderItemId: string, reason: string) {
  const normalized = reason.trim();
  if (!orderId || !orderItemId || normalized.length < 3) {
    return Promise.resolve({ data: null, error: new Error('Order, item, and a void reason are required.') });
  }
  return voidPersistedSubmittedOrderItem(orderId, orderItemId, normalized.slice(0, 500));
}

export function saveTakeawayPackaging(orderId: string, packaging: string[]) {
  return updateTakeawayPackaging(orderId, packaging);
}

export function getOrderBills(orderId: string) {
  if (!orderId) return Promise.resolve({ data: null, error: new Error('Order ID is required.') });
  return fetchOrderBills(orderId);
}

export function createEqualOrderSplit(orderId: string, billCount: number) {
  if (!orderId || !Number.isInteger(billCount) || billCount < 2 || billCount > 10) {
    return Promise.resolve({ data: null, error: new Error('Equal split details are invalid.') });
  }
  return createPersistedOrderBillSplit(orderId, { mode: 'EQUAL', billCount });
}

export function mapOrder(order: OrderRecord): Order {
  const metadata = order.adjustment_metadata || {};
  const voucher = typeof metadata.voucher === 'string'
    ? { code: metadata.voucher }
    : metadata.voucher || null;
  const batchIdentities = new Map(
    (order.order_item_batches || []).map((batch) => [batch.id, {
      batchNo: batch.batch_no,
      batchNumber: batch.batch_number || '',
    }]),
  );
  const payment = order.payments?.find(({ status }) => status === 'PAID') || order.payments?.[0];
  return {
    id: order.id,
    orderNumber: order.order_number,
    status: order.status,
    paymentStatus: order.payment_status,
    diningMode: order.dining_mode,
    createdAt: order.created_at,
    draftVersion: Number(order.draft_version || 0),
    subtotal: Number(order.subtotal || 0),
    tax: Number(order.tax || 0),
    serviceCharge: Number(order.service_charge || 0),
    taxName: order.tax_name || 'Tax',
    taxRate: Number(order.tax_rate || 0),
    taxMode: order.tax_mode || 'EXCLUSIVE',
    serviceChargeName: order.service_charge_name || 'Service Charge',
    serviceChargeRate: Number(order.service_charge_rate || 0),
    currencyCode: order.currency_code || null,
    rounding: Number(order.rounding || 0),
    discount: Number(order.discount || 0),
    adjustmentMetadata: { ...metadata, voucher },
    total: Number(order.total || 0),
    takeawayPackaging: order.takeaway_packaging || [],
    staffName: order.staff?.name || '',
    paymentId: payment?.id || null,
    paymentNumber: payment?.payment_number || null,
    payments: (order.payments || []).map((entry) => ({
      id: entry.id,
      paymentNumber: entry.payment_number || null,
      paymentMethod: entry.payment_method || '',
      amount: Number(entry.amount || 0),
      receivedAmount: entry.received_amount == null ? null : Number(entry.received_amount),
      changeAmount: entry.change_amount == null ? null : Number(entry.change_amount),
      splitType: entry.split_type || 'FULL',
      status: entry.status || '',
      paidAt: entry.paid_at || null,
      cashierName: entry.cashier?.name || '',
    })),
    table: order.restaurant_tables ? {
      id: order.restaurant_tables.id,
      tableNumber: order.restaurant_tables.table_number,
      tableName: order.restaurant_tables.table_name,
      area: order.restaurant_tables.area,
    } : null,
    items: (order.order_items || []).map((item) => mapOrderItem(item, batchIdentities)),
    statusHistory: (order.statusHistory || []).map((entry) => ({
      id: entry.id,
      previousStatus: entry.previous_status,
      newStatus: entry.new_status,
      changedAt: entry.changed_at,
      notes: entry.notes || '',
    })),
  };
}

export async function getUnpaidOrders(options: RequestOptions & { page?: number; pageSize?: number } = {}): Promise<ApiResult<{ rows: Order[]; total: number; page: number; pageSize: number }>> {
  const result = await fetchUnpaidOrders(options);
  if (result.error || !result.data) return { data: null, error: result.error };
  return { data: { ...result.data, rows: result.data.rows.map(mapOrder) }, error: null };
}

export function createOrder(input: CreateOrderInput): Promise<ApiResult<OrderRecord>> {
  try {
    return insertOrder(buildCreateOrderInput(input));
  } catch (error) {
    return Promise.resolve({
      data: null,
      error: error instanceof Error ? error : new Error('Unable to create order.'),
    });
  }
}

export async function getOrder(orderId: string, options: RequestOptions = {}): Promise<ApiResult<Order>> {
  const result = await fetchOrder(orderId, options);
  if (result.error || !result.data) return { data: null, error: result.error };
  return { data: mapOrder(result.data), error: null };
}

export function cancelOrder(orderId: string, notes = '') {
  const reason = String(notes).trim();
  if (!orderId || reason.length < 3) return Promise.resolve({ data: null, error: new Error('Order ID and cancellation reason are required.') });
  return cancelPersistedOrder(orderId, reason.slice(0, 500), { source: 'admin-orders' });
}

export function reopenOrder(orderId: string, reason = '') {
  const normalized = String(reason).trim();
  if (!orderId || normalized.length < 3) return Promise.resolve({ data: null, error: new Error('Order ID and reopen reason are required.') });
  return reopenPersistedOrder(orderId, normalized.slice(0, 500), { source: 'admin-orders' });
}

export function voidOrderWithManagerApproval(orderId: string, managerId: string, pin: string, reason: string) {
  if (!orderId || !managerId) return Promise.resolve({ data: null, error: new Error('Select a manager to approve this void.') });
  if (!/^\d{6}$/.test(pin)) return Promise.resolve({ data: null, error: new Error('Enter the manager’s 6-digit PIN.') });
  if (reason.trim().length < 3) return Promise.resolve({ data: null, error: new Error('Enter a void reason.') });
  return approveOrderVoid(orderId, { managerId, pin, reason: reason.trim().slice(0, 500) });
}

export function listOrderVoidApprovers(orderId: string) {
  if (!orderId) return Promise.resolve({ data: null, error: new Error('An order is required.') });
  return fetchOrderVoidApprovers(orderId);
}

export function subscribeToOrder(
  orderId: string,
  onChange: (order: OrderRecord) => void,
  onStatus?: (status: string) => void,
) {
  return subscribeToOrderChanges(orderId, (payload) => onChange(payload.new), onStatus);
}
