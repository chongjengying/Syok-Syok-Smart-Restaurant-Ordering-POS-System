import { parseMoneyToCents } from '../services/split-payment.service.js';

// Configured tax/service rates use numeric(7,4) in the existing schema.
export function parseChargeRate(value) {
  const text = String(value ?? '').trim();
  if (!/^\d+(?:\.\d{1,4})?$/.test(text)) return null;
  const rate = Number(text);
  return Number.isFinite(rate) && rate >= 0 && rate <= 100 ? rate : null;
}
const rateUnits = value => {
  const [whole, fraction = ''] = String(value).split('.');
  return BigInt(whole) * 10000n + BigInt(fraction.padEnd(4, '0'));
};
const roundRatio = (numerator, denominator) => (numerator + denominator / 2n) / denominator;

// This is an explicitly labelled single-item illustration, not an order pricer.
// Orders continue to use server-allocated discounts and per-item snapshots.
export function taxChargeExample(settings, subtotal, discount, orderType = 'DINE_IN') {
  const subtotalCents = parseMoneyToCents(subtotal), discountCents = parseMoneyToCents(discount);
  const taxRate = parseChargeRate(settings.tax_rate), serviceRate = parseChargeRate(settings.service_charge_rate);
  if (subtotalCents === null || discountCents === null || discountCents > subtotalCents) throw new Error('Enter valid example amounts with up to 2 decimal places; discount must not exceed subtotal.');
  if (taxRate === null || serviceRate === null) throw new Error('Enter tax and service charge rates from 0 to 100 with up to 4 decimal places.');
  if (!['EXCLUSIVE','INCLUSIVE'].includes(settings.tax_mode) || !Array.isArray(settings.service_charge_order_types) || typeof settings.tax_enabled !== 'boolean' || typeof settings.service_charge_enabled !== 'boolean') throw new Error('Tax and service charge configuration is incomplete.');
  const base = BigInt(subtotalCents - discountCents);
  const taxUnits = rateUnits(taxRate), serviceUnits = rateUnits(serviceRate);
  const tax = settings.tax_enabled ? roundRatio(base * taxUnits, settings.tax_mode === 'INCLUSIVE' ? 1000000n + taxUnits : 1000000n) : 0n;
  const service = settings.service_charge_enabled && settings.service_charge_order_types.includes(orderType) ? roundRatio(base * serviceUnits,1000000n) : 0n;
  const raw = base + service + (settings.tax_mode === 'EXCLUSIVE' ? tax : 0n);
  const increment = settings.rounding_rule === '0.05' ? 5n : settings.rounding_rule === '0.10' ? 10n : 1n;
  const total = roundRatio(raw,increment) * increment;
  if (total > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error('Example total exceeds the supported monetary range.');
  return { subtotal: subtotalCents, discount: discountCents, base: Number(base), tax: Number(tax), service: Number(service), rounding: Number(total-raw), total: Number(total) };
}
