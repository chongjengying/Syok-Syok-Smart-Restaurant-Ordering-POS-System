import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { getAllProducts, subscribeToCatalog } from '../services/catalog.service';
import {
  getProductCache,
  invalidateProductCache,
  isProductCacheStale,
  refreshProductCache,
  subscribeToProductCache,
  type ProductCacheEntry,
} from '../services/product-cache.service';
import type { Product } from '../types/product';
import { createRealtimeRecoveryTracker } from '../services/realtime-recovery.service';

interface ProductHookFilters {
  categoryId?: string | null;
  search?: string;
}

async function loadProductCatalogue(): Promise<Product[]> {
  const result = await getAllProducts();
  if (result.error || !result.data) {
    throw result.error || new Error('Unable to load products.');
  }
  return result.data;
}

function matchesSearch(product: Product, normalizedSearch: string): boolean {
  if (!normalizedSearch) return true;
  return [product.name, product.code, product.description, product.categoryName]
    .filter((value): value is string => typeof value === 'string')
    .some((value) => value.toLocaleLowerCase().includes(normalizedSearch));
}

export function useProducts({ categoryId = null, search = '' }: ProductHookFilters = {}) {
  const [cache, setCache] = useState<ProductCacheEntry | null>(() => getProductCache());
  const [isFetching, setIsFetching] = useState(() => isProductCacheStale(getProductCache()));
  const [error, setError] = useState('');
  const refreshSequence = useRef(0);
  const invalidateRefresh = useCallback(() => { refreshSequence.current++; }, []);

  const executeRefresh = useCallback(async (force = false) => {
    const sequence = ++refreshSequence.current;
    setIsFetching(true);
    try {
      let lastError: unknown;
      for (let attempt = 0; attempt < 2; attempt += 1) {
        if (sequence !== refreshSequence.current) return;
        try {
          await refreshProductCache(loadProductCatalogue, force || attempt > 0);
          lastError = null;
          break;
        } catch (refreshError) {
          lastError = refreshError;
          if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 250));
        }
      }
      if (sequence !== refreshSequence.current) return;
      if (lastError) throw lastError;
      setError('');
    } catch (refreshError) {
      if (sequence === refreshSequence.current) setError(refreshError instanceof Error ? refreshError.message : 'Unable to load products.');
    } finally {
      if (sequence === refreshSequence.current) setIsFetching(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const unsubscribe = subscribeToProductCache((entry) => {
      if (active) setCache(entry);
    });

    const cached = getProductCache();
    setCache(cached);
    if (!cached || isProductCacheStale(cached)) void executeRefresh();

    const trackRealtime = createRealtimeRecoveryTracker();
    const unsubscribeRealtime = subscribeToCatalog(
      () => {
        invalidateProductCache();
        void executeRefresh(true);
      },
      (status) => {
        const realtime = trackRealtime(status);
        if (realtime.failed) setError('Live catalogue updates are temporarily unavailable.');
        if (realtime.shouldRefetch) {
          invalidateProductCache();
          void executeRefresh(true);
        }
      },
    );

    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible' && isProductCacheStale()) void executeRefresh();
    };
    const refreshWhenOnline = () => { if (isProductCacheStale()) void executeRefresh(); };
    document.addEventListener('visibilitychange', refreshWhenVisible);
    window.addEventListener('online', refreshWhenOnline);

    return () => {
      active = false;
      invalidateRefresh();
      unsubscribe();
      unsubscribeRealtime();
      document.removeEventListener('visibilitychange', refreshWhenVisible);
      window.removeEventListener('online', refreshWhenOnline);
    };
  }, [executeRefresh, invalidateRefresh]);

  const deferredSearch = useDeferredValue(search);
  const normalizedSearch = deferredSearch.trim().toLocaleLowerCase();
  const products = useMemo(() => (cache?.products || []).filter((product) => (
    (!categoryId || product.categoryId === categoryId) && matchesSearch(product, normalizedSearch)
  )), [cache, categoryId, normalizedSearch]);

  const hasCachedData = cache !== null;
  return {
    products,
    isLoading: !hasCachedData && isFetching,
    isInitialLoading: !hasCachedData && isFetching,
    isFetching,
    isBackgroundRefreshing: hasCachedData && isFetching,
    hasCachedData,
    error,
    refetch: () => executeRefresh(true),
  };
}
