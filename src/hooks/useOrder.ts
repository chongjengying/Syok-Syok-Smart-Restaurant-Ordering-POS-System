import { useCallback, useEffect, useState } from 'react';
import { getOrder, subscribeToOrder } from '../services/order.service';
import type { Order } from '../types/order';
import { createRealtimeRecoveryTracker } from '../services/realtime-recovery.service';

export function useOrder(orderId: string | null | undefined, enabled = true) {
  const [order, setOrder] = useState<Order | null>(null);
  const [isLoading, setIsLoading] = useState(Boolean(enabled && orderId));
  const [error, setError] = useState('');
  const [realtimeError, setRealtimeError] = useState('');
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision(value => value + 1), []);

  useEffect(() => {
    if (!enabled || !orderId) {
      setOrder(null);
      setError('');
      setRealtimeError('');
      setIsLoading(false);
      return undefined;
    }

    let active = true;
    let requestSequence = 0;
    const load = async ({ silent = false }: { silent?: boolean } = {}) => {
      const request = ++requestSequence;
      if (!silent) setIsLoading(true);
      try {
        const result = await getOrder(orderId);
        if (!active || request !== requestSequence) return;
        if (result.error || !result.data) {
          setError(result.error?.message || 'Unable to load order details.');
        } else {
          setOrder(result.data);
          setError('');
        }
      } catch (cause) {
        if (active && request === requestSequence) setError(cause instanceof Error ? cause.message : 'Unable to load order details.');
      } finally { if (active && request === requestSequence) setIsLoading(false); }
    };

    void load();
    const trackRealtime = createRealtimeRecoveryTracker();
    const unsubscribe = subscribeToOrder(
      orderId,
      () => { void load({ silent: true }); },
      (status) => {
        const realtime = trackRealtime(status);
        if (active && realtime.failed) setRealtimeError('Live order updates are temporarily unavailable.');
        if (active && realtime.connected) setRealtimeError('');
        if (active && realtime.shouldRefetch) void load({ silent: true });
      },
    );
    return () => {
      active = false;
      unsubscribe();
    };
  }, [enabled, orderId, revision]);

  return { order, isLoading, error: error || realtimeError, refresh };
}

export const useOrderDetails = useOrder;
