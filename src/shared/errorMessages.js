import { getCurrentLanguage, translate } from '../utils/i18n.js';

const ERROR_MESSAGES = {
  AUTH_REQUIRED: 'Your session has expired. Sign in again to continue.',
  AUTHENTICATION_REQUIRED: 'Your session has expired. Sign in again to continue.',
  SESSION_EXPIRED: 'Your session has expired. Sign in again to continue.',
  ACTIVE_PROFILE_REQUIRED: 'Your staff session is no longer active. Sign in again or contact a manager.',
  ACTIVE_SHIFT_SIGN_OUT_BLOCKED: translate('en', 'activeShiftSignOutMessage'),
  TABLE_NOT_AVAILABLE: 'This table is already occupied or unavailable. Refresh the tables and choose another one.',
  ACTIVE_ORDER_EXISTS: 'This table already has an active order. Open the existing table order instead.',
  TABLE_HAS_ACTIVE_ORDER: 'This table already has an active order and cannot be changed yet.',
  TABLE_NOT_AWAITING_CLEANING: 'This table is not ready to start cleaning.',
  DESTINATION_TABLE_NOT_AVAILABLE: 'The destination table is no longer available. Refresh and choose another table.',
  PRODUCT_NOT_AVAILABLE: 'One or more products are no longer available. Remove them from the cart and try again.',
  PRODUCT_NOT_AVAILABLE_AT_BRANCH: 'This product is not available at the current branch.',
  PRODUCT_SOLD_OUT: 'This product is currently sold out. Refresh the menu and choose another item.',
  INSUFFICIENT_STOCK: 'There is not enough stock at this branch. Reduce the quantity or choose another item.',
  MENU_PRICE_CHANGED: 'A menu price changed while this order was open. Review the cart, remove and add the affected item at its current price, then send again.',
  CATEGORY_NOT_AVAILABLE: 'This product category is no longer available.',
  INVALID_BRANCH_PRICE: 'This product does not have a valid selling price for the current branch.',
  ORDER_NOT_EDITABLE: 'This order can no longer be edited. Refresh the order to see its latest status.',
  ORDER_BRANCH_MISMATCH: 'This order belongs to a different branch and cannot be changed here.',
  OPTION_NOT_AVAILABLE: 'A selected product option is no longer available. Review the item and try again.',
  INVALID_OPTION_SELECTION_COUNT: 'The required product options changed. Review the item and select valid options before sending.',
  INVALID_MODIFIER_CONFIGURATION: 'This product cannot be ordered with its current option settings. Ask a manager to review the menu.',
  INVALID_ITEM_QUANTITY: 'An item quantity is invalid. Use a whole number between 1 and 99.',
  INVALID_QUANTITY: 'An item quantity is invalid. Use a whole number between 1 and 99.',
  PRICE_CHANGED: 'A product price changed. The updated database price is shown in the final order total.',
  ORDER_CREATION_FAILED: 'The order could not be created. Nothing was charged. Review the order and try again.',
  DRAFT_CREATION_FAILED: 'The order could not be started. Refresh the tables and try again.',
  ORDER_APPEND_FAILED: 'The add-on items could not be added. The existing order was not changed.',
  KITCHEN_START_FAILED: 'The kitchen could not start this order. Refresh the ticket and try again.',
  ORDER_NOT_READY_TO_START: 'This ticket is no longer waiting to start. Refresh the kitchen queue.',
  KITCHEN_UPDATE_FAILED: 'The kitchen status could not be updated. Refresh the ticket and try again.',
  ORDER_TRANSITION_REJECTED: 'The order status could not be changed. Refresh the order and try again.',
  NETWORK_ERROR: 'Cannot reach the POS server. Check the network connection and try again.',
  REQUEST_TIMEOUT: 'The POS server did not respond in time. Check the connection and retry.',
  PAYMENT_PROVIDER_UNAVAILABLE: 'The payment provider did not confirm the payment. Do not retry the charge until its status is checked.',
  PAYMENT_COMPLETION_FAILED: 'The payment could not be recorded. Check the order before trying again.',
  TRUSTED_PAYMENT_REVERSAL_REQUIRED: 'This payment needs a verified provider reversal before it can be refunded or voided.',
  PAYMENT_AMOUNT_MISMATCH: 'The order total changed before payment. Refresh the bill and confirm the updated amount.',
  INVALID_PAYMENT_AMOUNT: 'Enter a payment amount greater than zero and no more than the remaining balance.',
  PAYMENT_EXCEEDS_BALANCE: 'This payment exceeds the current remaining balance. Refresh the bill and try again.',
  INSUFFICIENT_CASH_RECEIVED: 'The cash received is less than the applied payment amount.',
  ITEM_ALLOCATIONS_REQUIRED: 'Select at least one unpaid item quantity.',
  ORDER_ITEM_NOT_FOUND: 'A selected order item is no longer available. Refresh the bill.',
  ORDER_ITEM_ALREADY_PAID: 'One of the selected item quantities has already been paid on another terminal.',
  ORDER_ITEM_ALLOCATED_TWICE: 'The same order item was included twice in this payment.',
  EQUAL_SPLIT_BILL_REQUIRED: 'Select the equal share being paid.',
  BILL_ALREADY_PAID: 'This split has already been paid. Refresh the bill.',
  ORDER_HAS_LEGACY_BILL_SPLIT: 'This order already has an equal split plan. Pay one of its remaining shares.',
  REPORT_DATE_RANGE_REQUIRED: 'Select both a start date and an end date for this report.',
  INVALID_DATE_RANGE: 'The report start date must not be after the end date.',
  REPORT_DATE_RANGE_TOO_LARGE: 'Select a report range of 366 days or less.',
  ORDER_HAS_UNSENT_ITEMS: 'Send or remove all draft items before taking payment.',
  ORDER_ALREADY_PAID: 'This order has already been paid. Refresh the order before taking another payment.',
  PAYMENT_ALREADY_CONFIRMED: 'A payment has already been completed for this order.',
  IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST: 'This request was already used for different details. Refresh and try again.',
  INVALID_ORDER_TRANSITION: 'The order status changed on another device. Refresh before trying the action again.',
  ORDER_NOT_READY: 'This order is no longer ready for that action. Refresh the list.',
  INSUFFICIENT_PERMISSION: 'Your staff role does not have permission to perform this action.',
  SERVER_ERROR: 'The POS server could not complete the request. Try again or contact support if it continues.',
};

const FALLBACK_KEYS = {
  defaultOperationFailed: { en: 'The operation could not be completed. Please try again.', zh: '操作无法完成，请重试。', ms: 'Operasi tidak dapat diselesaikan. Sila cuba lagi.' },
  defaultRequestFailed: { en: 'The request could not be completed. Please try again.', zh: '请求无法完成，请重试。', ms: 'Permintaan tidak dapat diselesaikan. Sila cuba lagi.' },
  priceChanged: { en: 'A product price changed. The database total is RM {persisted} instead of the RM {preview} preview.', zh: '商品价格已变更。数据库总额为 RM {persisted}，而不是预览中的 RM {preview}。', ms: 'Harga produk telah berubah. Jumlah pangkalan data ialah RM {persisted}, bukan pratonton RM {preview}.' },
};

function getLocalizedFallback(key, variables = {}) {
  const language = getCurrentLanguage();
  const template = FALLBACK_KEYS[key]?.[language] ?? FALLBACK_KEYS[key]?.en ?? '';
  return String(template).replace(/\{(\w+)\}/g, (_, name) => String(variables[name] ?? `{${name}}`));
}

export function getErrorCode(error) {
  const code = typeof error?.code === 'string' ? error.code.toUpperCase() : '';
  if (ERROR_MESSAGES[code]) return code;
  // PostgreSQL exceptions commonly use P0001 as their code and put the
  // actionable business error in message instead.
  const message = typeof error === 'string' ? error : error?.message || '';
  const tokens = String(message).toUpperCase().match(/[A-Z][A-Z0-9_]+/g) || [];
  return tokens.find(token => ERROR_MESSAGES[token]) || code;
}

function knownErrorMessage(code) {
  return code === 'ACTIVE_SHIFT_SIGN_OUT_BLOCKED'
    ? translate(getCurrentLanguage(), 'activeShiftSignOutMessage') : ERROR_MESSAGES[code];
}

export function getUserErrorMessage(error, fallback = getLocalizedFallback('defaultOperationFailed')) {
  const code = getErrorCode(error);
  if (ERROR_MESSAGES[code]) return knownErrorMessage(code);
  if (error && typeof error === 'object' && Number(error.status) === 401) return ERROR_MESSAGES.SESSION_EXPIRED;
  if (error instanceof Error && error.message?.trim()) return error.message.trim();
  return fallback;
}

export function getApiErrorMessage({ code, status, serverMessage }) {
  const normalizedCode = getErrorCode({ code, message: serverMessage });
  if (ERROR_MESSAGES[normalizedCode]) return knownErrorMessage(normalizedCode);
  if (Number(status) === 401) return ERROR_MESSAGES.SESSION_EXPIRED;
  if (Number(status) >= 500) return ERROR_MESSAGES.SERVER_ERROR;
  return String(serverMessage || '').trim() || getLocalizedFallback('defaultRequestFailed');
}

export function getPriceChangeMessage(previewTotal, persistedTotal) {
  const preview = Number(previewTotal);
  const persisted = Number(persistedTotal);
  if (!Number.isFinite(preview) || !Number.isFinite(persisted) || Math.abs(preview - persisted) < 0.01) return '';
  return getLocalizedFallback('priceChanged', {
    persisted: persisted.toFixed(2),
    preview: preview.toFixed(2),
  });
}

export { ERROR_MESSAGES };
