import { useCallback, useEffect, useRef, useState } from 'react';
import { getUnpaidOrders } from '../services/order.service';
import { subscribeToKitchenQueue } from '../services/kitchen.service';
import type { Order } from '../types/order';
import { createRealtimeRecoveryTracker } from '../services/realtime-recovery.service';

export function useUnpaidOrders(enabled = true, pageSize = 24) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(enabled);
  const [error, setError] = useState('');
  const [realtimeError, setRealtimeError] = useState('');
  const lifecycle = useRef<AbortController | null>(null);
  const requestSequence = useRef(0);
  const invalidate = useCallback(() => { requestSequence.current++; }, []);

  const refresh = useCallback(async ({ silent = false }: { silent?: boolean } = {}) => {
    if (!enabled) return;
    const signal = lifecycle.current?.signal;
    if (signal?.aborted) return;
    const request = ++requestSequence.current;
    if (!silent) setIsLoading(true);
    const result = await getUnpaidOrders({ page, pageSize, signal });
    if (signal?.aborted || request !== requestSequence.current) return;
    if (result.error || !result.data) setError(result.error?.message || 'Unable to load unpaid orders.');
    else {
      setOrders(result.data.rows);
      setTotal(result.data.total);
      setError('');
    }
    setIsLoading(false);
  }, [enabled, page, pageSize]);

  useEffect(() => {
    if (!enabled) { setOrders([]); setTotal(0); setError(''); setRealtimeError(''); setIsLoading(false); return undefined; }
    const controller = new AbortController();
    lifecycle.current = controller;
    void refresh();
    const trackRealtime = createRealtimeRecoveryTracker();
    let active = true;
    const unsubscribe = subscribeToKitchenQueue(
      () => { if (active) void refresh({ silent: true }); },
      (status) => {
        const realtime = trackRealtime(status);
        if (active && realtime.failed) setRealtimeError('Live unpaid-order updates are temporarily unavailable.');
        if (active && realtime.connected) setRealtimeError('');
        if (active && realtime.shouldRefetch) void refresh({ silent: true });
      },
    );
    return () => { active = false; invalidate(); controller.abort(); unsubscribe(); };
  }, [enabled, refresh, invalidate]);

  return { orders, isLoading, error: error || realtimeError, refresh, page, setPage, pageSize, total };
}
