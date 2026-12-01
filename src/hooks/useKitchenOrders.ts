import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getKitchenQueue,
  subscribeToKitchenQueue,
  type KitchenTicket,
} from '../services/kitchen.service';
import { createRealtimeRecoveryTracker } from '../services/realtime-recovery.service';

export function useKitchenOrders(enabled = true, pageSize = 25) {
  const [orders, setOrders] = useState<KitchenTicket[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(Boolean(enabled));
  const [error, setError] = useState('');
  const [realtimeError, setRealtimeError] = useState('');
  const lifecycle = useRef<AbortController | null>(null);
  const requestSequence = useRef(0);
  const invalidate = useCallback(() => { requestSequence.current++; }, []);

  const refresh = useCallback(async (
    { signal, silent = false }: { signal?: AbortSignal; silent?: boolean } = {},
  ) => {
    if (!enabled) return;
    const request = ++requestSequence.current;
    if (!silent) setIsLoading(true);
    const requestSignal = signal || lifecycle.current?.signal;
    if (requestSignal?.aborted) return;
    const result = await getKitchenQueue({ signal: requestSignal, page, pageSize });
    if (requestSignal?.aborted || request !== requestSequence.current) return;
    if (result.error || !result.data) {
      setError(result.error?.message || 'Unable to load the kitchen queue.');
    } else {
      setOrders(result.data.rows);
      setTotal(result.data.total);
      setError('');
    }
    setIsLoading(false);
  }, [enabled, page, pageSize]);

  useEffect(() => {
    if (!enabled) {
      setOrders([]);
      setError('');
      setRealtimeError('');
      setIsLoading(false);
      return undefined;
    }

    const controller = new AbortController();
    lifecycle.current = controller;
    let active = true;
    const trackRealtime = createRealtimeRecoveryTracker();
    void refresh({ signal: controller.signal });
    const unsubscribe = subscribeToKitchenQueue(
      () => { if (active) void refresh({ silent: true }); },
      (status) => {
        const realtime = trackRealtime(status);
        if (active && realtime.failed) {
          setRealtimeError('Live kitchen updates are temporarily unavailable.');
        }
        if (active && realtime.connected) setRealtimeError('');
        if (active && realtime.shouldRefetch) void refresh({ silent: true });
      },
    );

    return () => {
      active = false;
      invalidate();
      controller.abort();
      unsubscribe();
    };
  }, [enabled, refresh, invalidate]);

  return { orders, isLoading, error: error || realtimeError, refresh, page, setPage, pageSize, total };
}
