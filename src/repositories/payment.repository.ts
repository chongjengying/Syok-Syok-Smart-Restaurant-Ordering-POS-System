import { supabase } from '../infrastructure/supabase/client';
import { apiRequest } from '../infrastructure/supabase/functionsClient';
import type { ApiResult, RequestOptions } from '../types/api';
import type { DailySalesFilters, DailySalesRow, PaymentCapability, PaymentMethod, PaymentProvider, PaymentSummary, ProductSalesRow, SplitPaymentInput } from '../types/payment';

export function fetchPaymentCapabilities({ signal }: RequestOptions = {}) {
  return apiRequest('payments', { signal }) as Promise<ApiResult<{ methods: PaymentCapability[] }>>;
}

export function fetchDailySalesReport(query: DailySalesFilters = {}, { signal }: RequestOptions = {}) {
  return apiRequest('payments', { path: 'report/daily', query, signal }) as Promise<ApiResult<DailySalesRow[]>>;
}

export function fetchProductSalesReport(query: DailySalesFilters, { signal }: RequestOptions = {}) {
  return apiRequest('payments', { path: 'report/products', query, signal }) as Promise<ApiResult<ProductSalesRow[]>>;
}

export function fetchPaymentSummary(orderId: string, { signal }: RequestOptions = {}) {
  return apiRequest('payments', { path: 'summary', query: { orderId }, signal }) as Promise<ApiResult<PaymentSummary>>;
}

export function fetchPaymentProviders({ signal }: RequestOptions = {}) {
  return apiRequest('payments', { path: 'providers', signal }) as Promise<ApiResult<PaymentProvider[]>>;
}

export function savePaymentProviders(providers: Array<Partial<PaymentProvider>>) {
  return apiRequest('payments', { path: 'providers', method: 'POST', body: { providers } }) as Promise<ApiResult<PaymentProvider[]>>;
}

export function submitPayment(
  orderId: string,
  paymentMethod: PaymentMethod,
  finalAmount: number,
  idempotencyKey: string,
  receivedAmount?: number,
  submitTakeaway = false,
  paymentReference?: string,
  providerId?: string | null,
) {
  return apiRequest('payments', {
    method: 'POST',
    body: { orderId, paymentMethod, finalAmount, idempotencyKey, receivedAmount, submitTakeaway, paymentReference, providerId },
  }) as Promise<ApiResult<unknown>>;
}

export function submitBillPayment(billId: string, payments: Array<{ method: string; amount: number; receivedAmount?: number }>, idempotencyKey: string) {
  return apiRequest('payments', { method: 'POST', body: { billId, payments, idempotencyKey } }) as Promise<ApiResult<Record<string, unknown>>>;
}

export function submitSplitPayment(input: SplitPaymentInput) {
  return apiRequest('payments', { method: 'POST', body: input }) as Promise<ApiResult<{
    payment: Record<string, unknown>;
    summary: PaymentSummary;
    replayed: boolean;
  }>>;
}

export function submitRefund(orderId: string, reason: string, idempotencyKey: string, amount?: number | null, items: Array<{ orderItemId: string; quantity: number }> = []) {
  return apiRequest('payments', {
    path: 'refund',
    method: 'POST',
    body: { orderId, reason, idempotencyKey, amount, items },
  }) as Promise<ApiResult<Record<string, unknown>>>;
}

export function submitPaymentVoid(paymentId: string, reason: string, idempotencyKey: string) {
  return apiRequest('payments', { path: 'void', method: 'POST', body: { paymentId, reason, idempotencyKey, deviceContext: { source: 'admin-payments' } } }) as Promise<ApiResult<Record<string, unknown>>>;
}

export function fetchReceipt(orderId: string, { signal }: RequestOptions = {}) {
  return apiRequest('payments', { path: 'receipt', query: { orderId }, signal }) as Promise<ApiResult<Record<string, unknown>>>;
}

export function submitReceiptReprint(receiptId: string, reason: string) {
  return apiRequest('payments', { path: 'receipt/reprint', method: 'POST', body: { receiptId, reason, deviceContext: { source: 'admin-payments' } } }) as Promise<ApiResult<Record<string, unknown>>>;
}

// Use the existing permission-checked refund history RPC, including for custom
// roles. Read every matching page and match the order ID exactly.
export async function fetchOrderRefunds(orderId: string, orderNumber?: string) {
  const rows = [];
  for (let offset = 0; ; offset += 100) {
    const result = await supabase.rpc('list_admin_refunds', {
      p_search: orderNumber || null, p_status: 'COMPLETED', p_refund_type: null,
      p_date_from: null, p_date_to: null, p_limit: 100, p_offset: offset,
    });
    if (result.error) return { data: null, error: result.error };
    const page = result.data || [];
    rows.push(...page.filter(row => row.order_id === orderId).map(row => ({
      id: row.id, amount: row.amount,
      refund_items: (row.items || []).map(item => ({ order_item_id: item.orderItemId, quantity: item.quantity })),
    })));
    if (page.length < 100) return { data: rows, error: null };
  }
}
