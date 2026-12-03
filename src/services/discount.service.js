import { parseMoneyToCents } from './split-payment.service';
import { supabase } from '../infrastructure/supabase/client';
import { requestManualOrderDiscount } from '../repositories/order.repository';

export const DISCOUNT_KINDS = Object.freeze(['VOUCHER', 'PROMOTION', 'MANUAL', 'MEMBER', 'STAFF', 'ITEM', 'CATEGORY']);

export function calculateDiscount({ subtotal, type, value, maximum }) {
  const base = BigInt(parseMoneyToCents(subtotal) ?? 0);
  const units = BigInt(parseMoneyToCents(value) ?? 0);
  // Percentage values have two decimal places; round monetary cents half-up,
  // matching PostgreSQL numeric round rather than binary floating point.
  const raw = String(type).toUpperCase() === 'PERCENTAGE' ? (base * units + 5000n) / 10000n : units;
  const cap = maximum == null ? raw : BigInt(parseMoneyToCents(maximum) ?? 0);
  return Number([base, raw, cap].reduce((lowest, amount) => amount < lowest ? amount : lowest)) / 100;
}

function friendly(error) {
  const message = String(error?.message || '');
  const messages = {
    VOUCHER_NOT_FOUND: 'Voucher code not found.', VOUCHER_INACTIVE: 'This voucher is inactive.',
    VOUCHER_NOT_ACTIVE_YET: 'This voucher is not active yet.', VOUCHER_EXPIRED: 'This voucher has expired.',
    VOUCHER_MINIMUM_SPEND: 'The order does not meet this voucher’s minimum spend.',
    VOUCHER_ORDER_TYPE: 'This voucher cannot be used for this order type.',
    VOUCHER_USAGE_LIMIT: 'This voucher has reached its usage limit.',
    VOUCHER_ROLE_FORBIDDEN: 'Your staff role cannot redeem this voucher.',
    VOUCHER_APPROVAL_REQUIRED: 'This voucher requires manager approval, which is not available yet.',
    VOUCHER_TIME_NOT_ALLOWED: 'This voucher is not available at this time.',
    VOUCHER_DAY_NOT_ALLOWED: 'This voucher is not available today.',
    VOUCHER_STACKING_CONFLICT: 'This voucher cannot be combined with the current promotion or manual discount.',
    VOUCHER_NO_ELIGIBLE_ITEMS: 'This voucher has no eligible items in this order.',
    VOUCHER_BRANCH: 'This voucher does not apply to this outlet.',
    ORDER_NOT_EDITABLE: 'This order has already been paid or completed and cannot be changed.',
    INSUFFICIENT_PERMISSION: 'You do not have permission to apply vouchers.',
  };
  return Object.entries(messages).find(([code]) => message.includes(code))?.[1] || message || 'Unable to process voucher.';
}

export async function applyVoucherToOrder(orderId, code) {
  const { data, error } = await supabase.rpc('apply_voucher_to_order', {
    p_order_id: orderId,
    p_code: String(code || '').trim().toUpperCase(),
  });
  if (error) return { data: null, error: Object.assign(new Error(friendly(error)), { code: error.code }) };
  if (data?.ok === false) return { data: null, error: Object.assign(new Error(friendly({ message: data.code })), { code: data.code }) };
  return { data, error: null };
}

export async function removeVoucherFromOrder(orderId) {
  const { data, error } = await supabase.rpc('remove_voucher_from_order', { p_order_id: orderId });
  return error ? { data: null, error: new Error(friendly(error)) } : { data, error: null };
}

export function requestManualDiscount(orderId, { discountType, value, reason, managerId, pin } = {}) {
  const type = String(discountType || '').toUpperCase();
  const amount = Number(value);
  if (!orderId || !['PERCENTAGE', 'FIXED_AMOUNT'].includes(type) || !Number.isFinite(amount) || amount <= 0 || String(reason || '').trim().length < 3) {
    return Promise.resolve({ data: null, error: new Error('Enter a valid discount type, value, and reason.') });
  }
  return requestManualOrderDiscount(orderId, {
    discountType: type, value: amount, reason: String(reason).trim(),
    ...(managerId ? { managerId } : {}), ...(pin ? { pin } : {}),
  });
}
