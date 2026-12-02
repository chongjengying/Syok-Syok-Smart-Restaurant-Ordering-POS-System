import { useCallback, useEffect, useRef, useState } from 'react';
import { subscribeToKitchenQueue } from '../services/kitchen.service';
import { getReadyToServeOrders } from '../services/serving.service';
import type { KitchenOrder } from '../types/kitchen';
import { createRealtimeRecoveryTracker } from '../services/realtime-recovery.service';

export function useReadyToServeOrders(enabled = true) {
  const [orders, setOrders] = useState<KitchenOrder[]>([]);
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
    const result = await getReadyToServeOrders({ signal });
    if (signal?.aborted || request !== requestSequence.current) return;
    if (result.error || !result.data) setError(result.error?.message || 'Unable to load ready orders.');
    else {
      setOrders(result.data);
      setError('');
    }
    setIsLoading(false);
  }, [enabled]);

  useEffect(() => {
    if (!enabled) { setOrders([]); setError(''); setRealtimeError(''); setIsLoading(false); return undefined; }
    const controller = new AbortController();
    lifecycle.current = controller;
    void refresh();
    const trackRealtime = createRealtimeRecoveryTracker();
    let active = true;
    const unsubscribe = subscribeToKitchenQueue(
      () => { if (active) void refresh({ silent: true }); },
      (status) => {
        const realtime = trackRealtime(status);
        if (active && realtime.failed) setRealtimeError('Live ready-order updates are temporarily unavailable.');
        if (active && realtime.connected) setRealtimeError('');
        if (active && realtime.shouldRefetch) void refresh({ silent: true });
      },
    );
    return () => { active = false; invalidate(); controller.abort(); unsubscribe(); };
  }, [enabled, refresh, invalidate]);

  return { orders, isLoading, error: error || realtimeError, refresh };
}
