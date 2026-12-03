import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Exercise the hook with deterministic state and API responses, without a DOM.
const source = readFileSync(new URL('../src/hooks/useCheckout.js', import.meta.url), 'utf8')
  // The source file uses CRLF in the Windows checkout; support both newline styles
  // so the harness actually removes ESM imports before evaluating the hook.
  .replace(/^import .*;\r?\n/gm, '')
  .replace('export function useCheckout', 'function useCheckout');
let slots = [], cursor = 0;
const storage = new Map();
let persisted, failSave = false, savedVersions = [], voucherCalls = 0;
let voucherError = null, submitCalls = 0, removeCalls = 0, packagingCalls = 0;
const deps = {
  useState(initial) {
    const index = cursor++;
    if (!(index in slots)) slots[index] = initial;
    return [slots[index], value => { slots[index] = value; }];
  },
  useRef(initial) {
    const index = cursor++;
    if (!(index in slots)) slots[index] = { current: initial };
    return slots[index];
  },
  useCallback: callback => callback,
  useEffect() {},
  sessionStorage: { setItem: (key, value) => storage.set(key, value), getItem: key => storage.get(key), removeItem: key => storage.delete(key) },
  crypto: globalThis.crypto,
  createOrderDraft: async () => ({ data: { id: 'new-order' }, error: null }),
  getOrder: async () => ({ data: persisted, error: null }),
  applyVoucherToOrder: async () => { voucherCalls++; return { data: {}, error: voucherError }; },
  removeVoucherFromOrder: async () => { removeCalls++; return { data: {}, error: null }; },
  saveTakeawayPackaging: async () => { packagingCalls++; return { data: {}, error: null }; },
  submitOrder: async () => {
    submitCalls++;
    persisted = { ...persisted, status: 'CONFIRMED', items: persisted.items.map(item => ({ ...item, itemStatus: 'SUBMITTED' })) };
    return { data: { id: persisted.id }, error: null };
  },
  saveOrderDraftItems: async (_id, _cart, version) => {
    savedVersions.push(version);
    if (failSave) return { data: null, error: { code: 'STALE_DRAFT_VERSION' } };
    persisted = { ...persisted, draftVersion: version + 1 };
    return { data: { draft_version: version + 1 }, error: null };
  },
};
const useCheckout = new Function(...Object.keys(deps), `${source}\nreturn useCheckout;`)(...Object.values(deps));
function render(overrides = {}) {
  cursor = 0;
  return useCheckout({ enabled: true, cart: [], diningMode: 'dine-in', tableId: 'table', tableLabel: 'T1', ...overrides });
}
function order(overrides = {}) {
  return { id: 'old-order', status: 'DRAFT', paymentStatus: 'PENDING', draftVersion: 8, items: [], ...overrides };
}
persisted = order();
let hook = render();
assert.equal((await hook.openExistingOrder('old-order')).error, null, 'Pending table drafts must reopen');
hook = render();
await hook.createDraftContext('dine-in', 'table', 'T1');
hook = render();
persisted = order({ id: 'new-order', draftVersion: 1 });
await hook.saveDraftCart([]);
assert.equal(savedVersions.at(-1), 0, 'A new table draft inherited the previous draft version');

hook = render();
failSave = true;
persisted = order({ id: 'new-order', draftVersion: 3, items: [{ itemStatus: 'DRAFT', productId: 'remote-product', name: 'Remote meal', unitPrice: 10, options: [], quantity: 2 }] });
const before = savedVersions.length;
const result = await hook.saveDraftCart([]);
assert.equal(savedVersions.length, before + 1, 'Conflicting cart was silently retried and could overwrite remote edits');
assert.equal(result.error.code, 'STALE_DRAFT_VERSION');
assert.equal(result.restoredCart[0].dish.id, 'remote-product');
hook = render();
assert.equal(hook.draftCart[0].quantity, 2);
const failedDraftVoucher = await hook.applyVoucher('SAVE5');
assert.equal(failedDraftVoucher.error.code, 'STALE_DRAFT_VERSION', 'Voucher application must report a failed draft save');
assert.equal(voucherCalls, 0, 'A voucher must not be applied against a draft that failed to save');
failSave = false;
await hook.saveDraftCart(result.restoredCart);
assert.equal(savedVersions.at(-1), 3, 'Review and retry must use the refreshed draft version');

persisted = order({ id: 'paid-order', status: 'CONFIRMED', paymentStatus: 'UNPAID' });
await hook.openExistingOrder('paid-order');
hook = render();
assert.equal(hook.pendingOrder.id, 'paid-order');
persisted = order({ id: 'paid-order', status: 'CONFIRMED', paymentStatus: 'PAID' });
const completed = await hook.submitPayment({ orderId: 'paid-order', paymentMethod: 'MULTIPLE' });
assert.equal(completed.error, null, 'A confirmed payment must complete without a second payment request');
hook = render();
assert.equal(hook.pendingOrder, null, 'A paid order should leave unpaid checkout state');
const retry = await hook.submitPayment({ orderId: 'paid-order', paymentMethod: 'MULTIPLE' });
assert.equal(retry.error, null, 'A paid order should still confirm after pending state clears');
const wrongOrder = await hook.submitPayment({ orderId: 'another-order', paymentMethod: 'MULTIPLE' });
assert.match(wrongOrder.error.message, /no longer active/, 'A different order must not be confirmed');

const voucherCart = [{ dish: { id: 'meal', name: 'Meal' }, quantity: 1, finalPrice: 11 }];
const voucherOrder = (mode = 'dine-in') => order({ id: `voucher-${mode}`, diningMode: mode,
  paymentStatus: 'UNPAID', subtotal: 11, discount: 5, total: 6,
  adjustmentMetadata: { voucher: { code: 'SAVE5' } }, items: [{ id: 'item', productId: 'meal', name: 'Meal',
    itemStatus: 'DRAFT', unitPrice: 11, quantity: 1, options: [] }] });
persisted = voucherOrder();
await hook.openExistingOrder(persisted.id);
hook = render({ cart: voucherCart, canApplyVoucher: true });
voucherError = new Error('This voucher has expired.');
assert.equal((await hook.sendOrder()).error, voucherError);
assert.equal(submitCalls, 0, 'Failed voucher validation must block submission');
assert.equal(removeCalls, 0, 'Failed voucher validation must never silently remove the discount');
voucherError = null;
const sent = await hook.sendOrder();
assert.equal(sent.error, null);
assert.equal(sent.data.total, 6);
assert.equal(sent.data.adjustmentMetadata.voucher.code, 'SAVE5');
assert.equal(submitCalls, 1);

persisted = voucherOrder('takeaway');
await hook.openExistingOrder(persisted.id);
hook = render({ cart: voucherCart, canApplyVoucher: true, diningMode: 'takeaway' });
voucherError = new Error('This voucher has expired.');
assert.equal((await hook.prepareTakeawayPayment(['PAPER_BAG'])).error, voucherError);
assert.equal(packagingCalls, 0, 'A failed voucher must block preparation for takeaway payment');
const firstVersion = savedVersions.at(-1);
voucherError = null;
const prepared = await hook.prepareTakeawayPayment(['PAPER_BAG']);
assert.equal(prepared.error, null);
assert.equal(prepared.data.total, 6);
assert.equal(savedVersions.at(-1), firstVersion + 1, 'Retry must use the version created by the previous save');
assert.equal(packagingCalls, 1);
assert.equal(removeCalls, 0);
console.log('VERIFIED PASS checkout: drafts, stale-save protection, paid handoff, voucher preservation and takeaway revalidation');
