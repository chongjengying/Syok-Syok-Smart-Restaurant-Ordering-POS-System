import { useCallback, useEffect, useRef, useState } from 'react';
import { getCategories, subscribeToCatalog } from '../services/catalog.service';
import type { Category } from '../types/category';
import { createRealtimeRecoveryTracker } from '../services/realtime-recovery.service';

export function useCategories() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [realtimeError, setRealtimeError] = useState('');
  const lifecycle = useRef<AbortController | null>(null);
  const requestSequence = useRef(0);
  const invalidate = useCallback(() => { requestSequence.current++; }, []);

  const refetch = useCallback(async ({ signal, silent = false }: { signal?: AbortSignal; silent?: boolean } = {}) => {
    const requestSignal = signal || lifecycle.current?.signal;
    if (requestSignal?.aborted) return;
    const request = ++requestSequence.current;
    if (!silent) setIsLoading(true);
    const result = await getCategories({ signal: requestSignal });
    if (requestSignal?.aborted || request !== requestSequence.current) return;
    if (result.error || !result.data) {
      if (!silent) setCategories([]);
      setError(result.error?.message || 'Unable to load categories.');
    } else {
      setCategories(result.data);
      setError('');
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    lifecycle.current = controller;
    let active = true;
    void refetch({ signal: controller.signal });
    const trackRealtime = createRealtimeRecoveryTracker();
    const unsubscribe = subscribeToCatalog(
      () => { if (active) void refetch({ silent: true }); },
      (status) => {
        const realtime = trackRealtime(status);
        if (active && realtime.failed) setRealtimeError('Live category updates are temporarily unavailable.');
        if (active && realtime.connected) setRealtimeError('');
        if (active && realtime.shouldRefetch) void refetch({ silent: true });
      },
    );
    return () => {
      active = false;
      invalidate();
      controller.abort();
      unsubscribe();
    };
  }, [refetch, invalidate]);

  return { categories, isLoading, error: error || realtimeError, refetch };
}
