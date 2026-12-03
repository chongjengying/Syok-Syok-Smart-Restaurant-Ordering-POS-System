import { useCallback, useEffect, useRef, useState } from 'react';
import { getTables, subscribeToTables } from '../services/table.service';
import type { RestaurantTable } from '../types/table';
import { createRealtimeRecoveryTracker } from '../services/realtime-recovery.service';

interface TableHookOptions {
  branchId?: string;
  includeInactive?: boolean;
}

export function useTables(enabled = true, { includeInactive = false, branchId }: TableHookOptions = {}) {
  const [tables, setTables] = useState<RestaurantTable[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [realtimeError, setRealtimeError] = useState('');
  const requestSequence = useRef(0);
  const invalidate = useCallback(() => { requestSequence.current++; }, []);

  const refresh = useCallback(async ({ signal, silent = false }: { signal?: AbortSignal; silent?: boolean } = {}) => {
    if (!enabled) return;
    const request = ++requestSequence.current;
    if (!silent) setIsLoading(true);
    const result = await getTables({ signal, includeInactive, branchId });
    if (signal?.aborted || request !== requestSequence.current) return;
    if (result.error || !result.data) {
      setError(result.error?.message || 'Unable to load restaurant tables.');
    } else {
      setTables(result.data);
      setError('');
    }
    setIsLoading(false);
  }, [enabled, includeInactive, branchId]);

  useEffect(() => {
    if (!enabled) {
      setTables([]);
      setError('');
      setRealtimeError('');
      setIsLoading(false);
      return undefined;
    }

    setTables([]);
    setError('');
    setIsLoading(true);
    let active = true;
    const controller = new AbortController();
    const trackRealtime = createRealtimeRecoveryTracker();
    const load = (silent = false) => active && refresh({ signal: controller.signal, silent });
    void load();
    const unsubscribe = subscribeToTables(
      () => { void load(true); },
      (status) => {
        const realtime = trackRealtime(status);
        if (active && realtime.failed) {
          setRealtimeError('Live table updates are temporarily unavailable.');
        }
        if (active && realtime.connected) setRealtimeError('');
        if (active && realtime.shouldRefetch) void load(true);
      },
    );

    return () => {
      active = false;
      invalidate();
      controller.abort();
      unsubscribe();
    };
  }, [enabled, refresh, invalidate]);

  return { tables, isLoading, error: error || realtimeError, refresh };
}

export const useRestaurantTables = useTables;
