import { useCallback, useEffect, useRef, useState } from 'react';
import { cancelOrder, createOrder, createOrderDraft, getOrder, saveOrderDraftItems, saveTakeawayPackaging, submitOrder } from '../services/order.service';
import { processPayment } from '../services/payment.service';
import { applyVoucherToOrder, removeVoucherFromOrder } from '../services/discount.service';
import { getProductById } from '../services/catalog.service';
import { invalidateProductCache } from '../services/product-cache.service';

const pendingOrderKey = 'pos.pendingOrderId';
const activeOrderKey = 'pos.activeOrderId';
const activeStatuses = new Set(['DRAFT', 'CONFIRMED', 'PREPARING', 'READY', 'SERVED']);

function activeOrderView(order, tableLabel = '') {
  return {
    id: order.id,
    orderId: order.order_number || order.orderNumber,
    status: order.status,
    paymentStatus: order.payment_status || order.paymentStatus,
    diningMode: order.dining_mode || order.diningMode,
    tableId: order.restaurant_table_id || order.table?.id || null,
    selectedTable: order.restaurant_tables?.table_number || order.table?.tableNumber || tableLabel,
    createdAt: order.created_at || order.createdAt,
    draftVersion: Number(order.draft_version ?? order.draftVersion ?? 0),
    total: Number(order.total || 0),
    subtotal: Number(order.subtotal || 0),
    discount: Number(order.discount || 0),
    tax: Number(order.tax || 0),
    serviceCharge: Number(order.service_charge || order.serviceCharge || 0),
    rounding: Number(order.rounding || 0),
    currencyCode: order.currency_code || order.currencyCode || null,
    adjustmentMetadata: order.adjustment_metadata || order.adjustmentMetadata || {},
  };
}

function pendingOrderView(order) {
  return {
    id: order.id,
    order_number: order.order_number || order.orderNumber,
    status: order.status,
    payment_status: order.payment_status || order.paymentStatus,
    dining_mode: order.dining_mode || order.diningMode,
    payment_id: order.payment_id || order.paymentId,
    total: Number(order.total || 0),
    created_at: order.created_at || order.createdAt,
  };
}

function draftCartView(order) {
  return (order.items || []).filter((item) => item.itemStatus === 'DRAFT').map((item) => ({
    orderItemId: item.id,
    dish: {
      id: item.productId, name: item.name, price: item.baseUnitPrice,
      description: '', optionGroups: [], isActive: true, isAvailable: true,
    },
    selectedOptions: item.options.map((option) => ({
      id: option.id, name: option.name, priceAdjustment: option.priceAdjustment,
      groupId: option.groupId || option.groupName, groupName: option.groupName, selectionType: 'MULTIPLE',
    })),
    portion: null,
    selectedAddOns: item.options.map((option) => ({ ...option, groupId: option.groupName, selectionType: 'MULTIPLE', price: option.priceAdjustment })),
    specialRequest: item.specialRequest,
    quantity: item.quantity,
    serviceMode: item.serviceMode,
    finalPrice: item.unitPrice,
  }));
}

async function refreshChangedCartPrices(cart) {
  const refreshed = [];
  for (const item of cart) {
    const current = await getProductById(item.dish.id);
    if (current.error || !current.data) return { data: null, error: current.error || new Error('The product is no longer available.') };
    const selectedOptions = [];
    let modifierPriceChanged = false;
    for (const selected of item.selectedOptions || []) {
      const group = (current.data.optionGroups || []).find((entry) => entry.options.some((option) => option.id === selected.id));
      const option = group?.options.find((entry) => entry.id === selected.id);
      if (!option) return { data: null, error: new Error('A selected option is no longer available. Review the item before sending.') };
      if (Math.round(Number(option.priceAdjustment) * 100) !== Math.round(Number(selected.priceAdjustment) * 100)) modifierPriceChanged = true;
      selectedOptions.push({ ...option, groupId: group.id, groupName: group.name, selectionType: group.selectionType });
    }
    const finalPrice = current.data.price + selectedOptions.reduce((sum, option) => sum + option.priceAdjustment, 0);
    const previousBasePrice = Number(item.finalPrice) - (item.selectedOptions || []).reduce((sum, option) => sum + Number(option.priceAdjustment), 0);
    const changed = Math.round(Number(current.data.price) * 100) !== Math.round(previousBasePrice * 100) || modifierPriceChanged;
    refreshed.push({ ...item, orderItemId: changed ? null : item.orderItemId,
      dish: current.data, selectedOptions, finalPrice,
      portion: selectedOptions.find((option) => option.selectionType === 'SINGLE') || null,
      selectedAddOns: selectedOptions.filter((option) => option.selectionType === 'MULTIPLE').map((option) => ({ ...option, price: option.priceAdjustment })),
    });
  }
  return { data: refreshed, error: null };
}

export function useCheckout({ enabled, cart, diningMode, tableId, tableLabel, canApplyVoucher = false }) {
  const [pendingOrder, setPendingOrder] = useState(null);
  const [activeOrder, setActiveOrder] = useState(null);
  const [draftCart, setDraftCart] = useState([]);
  const [orderHistory, setOrderHistory] = useState([]);
  const [isRestoring, setIsRestoring] = useState(Boolean(enabled));
  const requestKey = useRef(null);
  const paymentRequest = useRef(null);
  const draftSaveQueue = useRef(Promise.resolve({ data: null, error: null }));
  const draftVersion = useRef(0);

  const applyPersistedOrder = useCallback((order, fallbackTableLabel = '') => {
    const activeView = activeOrderView(order, fallbackTableLabel);
    draftVersion.current = activeView.draftVersion;
    setDraftCart(draftCartView(order));
    setOrderHistory((order.items || []).filter((item) => item.itemStatus !== 'DRAFT'));
    setActiveOrder(activeView);
    sessionStorage.setItem(activeOrderKey, order.id);
    if (['UNPAID', 'PARTIALLY_PAID'].includes(order.paymentStatus || order.payment_status)) {
      const pendingView = pendingOrderView(order);
      setPendingOrder(pendingView);
      sessionStorage.setItem(pendingOrderKey, order.id);
    } else {
      setPendingOrder(null);
      sessionStorage.removeItem(pendingOrderKey);
    }
    return activeView;
  }, []);

  useEffect(() => {
    if (!enabled) {
      setPendingOrder(null);
      setActiveOrder(null);
      setDraftCart([]);
      setOrderHistory([]);
      setIsRestoring(false);
      requestKey.current = null;
      return undefined;
    }

    let active = true;
    const restore = async () => {
      setIsRestoring(true);
      const storedOrderId = sessionStorage.getItem(activeOrderKey) || sessionStorage.getItem(pendingOrderKey);
      if (!storedOrderId) {
        if (active) setIsRestoring(false);
        return;
      }
      const result = await getOrder(storedOrderId);
      if (!active) return;
      if (result.error || result.data.status === 'CANCELLED') {
        sessionStorage.removeItem(activeOrderKey);
        sessionStorage.removeItem(pendingOrderKey);
      } else {
        applyPersistedOrder(result.data);
      }
      setIsRestoring(false);
    };
    void restore();
    return () => { active = false; };
  }, [applyPersistedOrder, enabled]);

  const beginCheckout = useCallback(() => {
    if (!requestKey.current) requestKey.current = crypto.randomUUID();
  }, []);

  const startNewOrderContext = useCallback(() => {
    draftVersion.current = 0;
    setPendingOrder(null);
    setActiveOrder(null);
    setDraftCart([]);
    setOrderHistory([]);
    requestKey.current = null;
    sessionStorage.removeItem(pendingOrderKey);
    sessionStorage.removeItem(activeOrderKey);
  }, []);

  const createDraftContext = useCallback(async (mode, selectedTableId, fallbackTableLabel = '') => {
    const idempotencyKey = crypto.randomUUID();
    const draft = await createOrderDraft(mode, mode === 'dine-in' ? selectedTableId : null, idempotencyKey);
    if (draft.error || !draft.data?.id) return draft;
    draftVersion.current = 0;
    const localDraft = {
      id: draft.data.id,
      orderId: 'NEW',
      status: 'DRAFT',
      paymentStatus: 'PENDING',
      diningMode: mode,
      tableId: mode === 'dine-in' ? selectedTableId : null,
      selectedTable: fallbackTableLabel,
      createdAt: new Date().toISOString(),
    };
    setPendingOrder(null);
    setActiveOrder(localDraft);
    setDraftCart([]);
    setOrderHistory([]);
    requestKey.current = idempotencyKey;
    sessionStorage.setItem(activeOrderKey, draft.data.id);
    sessionStorage.removeItem(pendingOrderKey);
    return { data: localDraft, error: null };
  }, []);

  const saveDraftCart = useCallback(async (nextCart) => {
    if (activeOrder?.isLocalDraft) {
      setDraftCart(nextCart);
      return { data: { items: nextCart }, error: null };
    }
    if (!activeOrder?.id) return { data: null, error: new Error('Create an order context before adding products.') };
    const orderId = activeOrder.id;
    const operation = draftSaveQueue.current.catch(() => null).then(async () => {
      const result = await saveOrderDraftItems(orderId, nextCart, draftVersion.current);
      // Refresh a conflicting draft, but never overwrite another terminal's
      // changes by retrying an old cart with the newer version.
      if (result.error?.code === 'STALE_DRAFT_VERSION' || result.error?.message?.toLowerCase().includes('stale draft')) {
        const latest = await getOrder(orderId);
        if (!latest.error) {
          applyPersistedOrder(latest.data, tableLabel);
          return {
            ...result,
            restoredCart: draftCartView(latest.data),
            error: Object.assign(new Error('This order was changed on another terminal. The latest cart has been loaded; please review it and try again.'), { code: 'STALE_DRAFT_VERSION' }),
          };
        }
      }
      if (result.error) return result;
      const persisted = await getOrder(orderId);
      if (persisted.error) return persisted;
      applyPersistedOrder(persisted.data, tableLabel);
      return { data: persisted.data, error: null };
    });
    draftSaveQueue.current = operation;
    return operation;
  }, [activeOrder?.id, activeOrder?.isLocalDraft, applyPersistedOrder, tableLabel]);

  const openExistingOrder = useCallback(async (orderId, fallbackTableLabel = '') => {
    const result = await getOrder(orderId);
    if (result.error) return result;
    const activeUnpaidOrder = activeStatuses.has(result.data.status)
      && ['PENDING', 'UNPAID', 'PARTIALLY_PAID'].includes(result.data.paymentStatus);
    const paidKitchenOrder = result.data.status === 'COMPLETED'
      && result.data.paymentStatus === 'PAID'
      && result.data.items.some((item) => ['SUBMITTED', 'PREPARING', 'READY'].includes(item.itemStatus));
    if (!activeUnpaidOrder && !paidKitchenOrder) {
      return { data: null, error: new Error('This table no longer has an active order.') };
    }
    requestKey.current = null;
    return { data: applyPersistedOrder(result.data, fallbackTableLabel), error: null };
  }, [applyPersistedOrder]);

  const sendOrder = useCallback(async () => {
    if (!requestKey.current) requestKey.current = crypto.randomUUID();
    if (activeOrder?.isLocalDraft) {
      const input = {
        cart,
        paymentMethod: 'CASH',
        diningMode,
        tableId: diningMode === 'dine-in' ? tableId : null,
        idempotencyKey: requestKey.current,
      };
      let created = await createOrder(input);
      // A transport timeout can happen after commit; the same key safely
      // returns the already-created order instead of inserting a duplicate.
      if (created.error?.retryable) created = await createOrder(input);
      if (created.error) return created;
      const persisted = await getOrder(created.data.id);
      if (persisted.error) return persisted;
      requestKey.current = null;
      return { data: applyPersistedOrder(persisted.data, tableLabel), error: null };
    }
    if (!activeOrder?.id) return { data: null, error: new Error('No active order context.') };
    const queuedSave = await draftSaveQueue.current;
    if (queuedSave.error) return queuedSave;
    const saved = await saveOrderDraftItems(activeOrder.id, cart, draftVersion.current);
    if (saved.error) return saved;
    draftVersion.current = Number(saved.data?.draft_version ?? draftVersion.current);
    const appliedVoucherCode = activeOrder.adjustmentMetadata?.voucher?.code;
    if (appliedVoucherCode && canApplyVoucher) {
      const recalculated = await applyVoucherToOrder(activeOrder.id, appliedVoucherCode);
      // A failed check must not silently remove the agreed discount and submit
      // a more expensive order. Staff can explicitly remove or change it.
      if (recalculated.error) return recalculated;
    }
    const result = await submitOrder(activeOrder.id, requestKey.current);
    if (result.error) {
      if (result.error.code === 'MENU_PRICE_CHANGED') {
        invalidateProductCache();
        const refreshed = await refreshChangedCartPrices(cart);
        if (refreshed.error) return { ...result, error: refreshed.error };
        return { ...result, restoredCart: refreshed.data };
      }
      const reconciled = await getOrder(activeOrder.id);
      const stillHasDrafts = reconciled.data?.items?.some((item) => item.itemStatus === 'DRAFT');
      if (reconciled.error || stillHasDrafts || reconciled.data?.status === 'DRAFT') return result;
      requestKey.current = null;
      return { data: applyPersistedOrder(reconciled.data, tableLabel), error: null };
    }

    const persisted = await getOrder(result.data.id);
    if (persisted.error) return persisted;
    requestKey.current = null;
    return { data: applyPersistedOrder(persisted.data, tableLabel), error: null };
  }, [activeOrder, applyPersistedOrder, canApplyVoucher, cart, diningMode, tableId, tableLabel]);

  const prepareTakeawayPayment = useCallback(async (packaging = []) => {
    if (diningMode !== 'takeaway') return { data: null, error: new Error('Only takeaway orders use pay before submit.') };
    if (!cart.length) return { data: null, error: new Error('Add at least one product before payment.') };
    if (!requestKey.current) requestKey.current = crypto.randomUUID();
    const queuedSave = await draftSaveQueue.current;
    if (queuedSave.error) return queuedSave;
    let orderId = activeOrder?.id || null;
    if (activeOrder?.isLocalDraft || !orderId) {
      const draft = await createOrderDraft('takeaway', null, requestKey.current);
      if (draft.error) return draft;
      orderId = draft.data.id;
    }
    const saved = await saveOrderDraftItems(orderId, cart, draftVersion.current);
    if (saved.error) return saved;
    draftVersion.current = Number(saved.data?.draft_version ?? draftVersion.current);
    const appliedVoucherCode = activeOrder?.adjustmentMetadata?.voucher?.code;
    if (appliedVoucherCode && canApplyVoucher) {
      const recalculated = await applyVoucherToOrder(orderId, appliedVoucherCode);
      if (recalculated.error) return recalculated;
    }
    const packagingResult = await saveTakeawayPackaging(orderId, packaging);
    if (packagingResult.error) return packagingResult;
    const persisted = await getOrder(orderId);
    if (persisted.error) return persisted;
    return { data: applyPersistedOrder(persisted.data), error: null };
  }, [activeOrder, applyPersistedOrder, canApplyVoucher, cart, diningMode]);

  const cancelPendingCheckout = useCallback(async () => ({ data: null, error: null }), []);

  const discardDraft = useCallback(async () => {
    if (activeOrder?.isLocalDraft) return { data: null, error: null };
    if (activeOrder?.status !== 'DRAFT') return { data: null, error: null };
    return cancelOrder(activeOrder.id, 'Draft discarded before submission');
  }, [activeOrder]);

  const submitPayment = useCallback(async ({ orderId, paymentMethod, finalAmount, receivedAmount, submitTakeaway = false, paymentReference = '', providerId = null }) => {
    // Split-bill payments are already committed by the payment RPC. The
    // final button only confirms the refreshed paid order; do not send the
    // UI's synthetic MULTIPLE method through the single-payment endpoint.
    if (paymentMethod === 'MULTIPLE') {
      if (!orderId || (orderId !== pendingOrder?.id && orderId !== activeOrder?.id)) {
        return { data: null, error: new Error('The paid order is no longer active. Reopen the order to confirm payment.') };
      }
      const persisted = await getOrder(orderId);
      if (persisted.error) return persisted;
      if (persisted.data.paymentStatus !== 'PAID') return { data: null, error: new Error('Payment status changed. Refresh the order.') };
      applyPersistedOrder(persisted.data, tableLabel);
      return { data: persisted.data, error: null };
    }
    if (!pendingOrder?.id) {
      return { data: null, error: new Error('No unpaid order is available for payment.') };
    }
    const authoritativeAmount = Number.isFinite(finalAmount) ? Number(finalAmount) : Number(pendingOrder.total);
    const signature = `${pendingOrder.id}|${paymentMethod}|${authoritativeAmount}`;
    if (paymentRequest.current?.signature !== signature) {
      paymentRequest.current = { signature, idempotencyKey: crypto.randomUUID() };
    }
    const paymentResult = await processPayment(
      pendingOrder.id,
      paymentMethod,
      authoritativeAmount,
      paymentRequest.current.idempotencyKey,
      receivedAmount,
      submitTakeaway,
      paymentReference,
      providerId,
    );
    if (paymentResult.error) {
      const reconciled = await getOrder(pendingOrder.id);
      if (reconciled.error || reconciled.data?.paymentStatus !== 'PAID' || !paymentResult.error.retryable) return paymentResult;
      applyPersistedOrder(reconciled.data, tableLabel);
      return { data: reconciled.data, error: null };
    }

    const persistedResult = await getOrder(pendingOrder.id);
    if (persistedResult.error) return persistedResult;
    if (persistedResult.data.paymentStatus !== 'PAID') {
      return { data: null, error: new Error('Payment was not confirmed by the backend.') };
    }
    applyPersistedOrder(persistedResult.data, tableLabel);
    paymentRequest.current = null;
    return { data: persistedResult.data, error: null };
  }, [activeOrder?.id, applyPersistedOrder, pendingOrder, tableLabel]);

  const applyVoucher = useCallback(async (code) => {
    if (!activeOrder?.id) return { data: null, error: new Error('Create an order before applying a voucher.') };
    const queuedSave = await draftSaveQueue.current;
    if (queuedSave.error) return queuedSave;
    const result = await applyVoucherToOrder(activeOrder.id, code);
    if (result.error) return result;
    const persisted = await getOrder(activeOrder.id);
    if (persisted.error) return persisted;
    applyPersistedOrder(persisted.data, tableLabel);
    return { data: { ...result.data, order: persisted.data }, error: null };
  }, [activeOrder?.id, applyPersistedOrder, tableLabel]);

  const removeVoucher = useCallback(async () => {
    if (!activeOrder?.id) return { data: null, error: new Error('No active order is available.') };
    const result = await removeVoucherFromOrder(activeOrder.id);
    if (result.error) return result;
    const persisted = await getOrder(activeOrder.id);
    if (persisted.error) return persisted;
    applyPersistedOrder(persisted.data, tableLabel);
    return { data: { ...result.data, order: persisted.data }, error: null };
  }, [activeOrder?.id, applyPersistedOrder, tableLabel]);

  const resetCheckout = useCallback(() => {
    draftVersion.current = 0;
    setPendingOrder(null);
    setActiveOrder(null);
    setDraftCart([]);
    setOrderHistory([]);
    requestKey.current = null;
    sessionStorage.removeItem(pendingOrderKey);
    sessionStorage.removeItem(activeOrderKey);
  }, []);

  return {
    activeOrder,
    draftCart,
    orderHistory,
    pendingOrder,
    authoritativeTotal: pendingOrder ? Number(pendingOrder.total || 0) : null,
    isRestoring,
    beginCheckout,
    cancelPendingCheckout,
    createDraftContext,
    discardDraft,
    openExistingOrder,
    sendOrder,
    prepareTakeawayPayment,
    saveDraftCart,
    startNewOrderContext,
    submitPayment,
    applyVoucher,
    removeVoucher,
    resetCheckout,
  };
}
