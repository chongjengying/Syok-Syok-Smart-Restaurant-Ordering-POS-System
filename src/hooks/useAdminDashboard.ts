import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ADMIN_DASHBOARD_CONFIG, type DashboardPreset } from '../config/admin-dashboard';
import { subscribeAdminDashboard } from '../repositories/admin.repository';
import { createDefaultDashboardFilters, getAdminDashboard, getPresetDateRange } from '../services/admin-dashboard.service';
import type { DashboardData, DashboardFilters } from '../types/admin-dashboard';

export function useAdminDashboard(enabled = true) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [filters, setFilters] = useState<DashboardFilters>(createDefaultDashboardFilters);
  const [isLoading, setIsLoading] = useState(enabled);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const mounted = useRef(true);
  const settledFilters = useRef<DashboardFilters | null>(null);
  const lastSnapshot = useRef<{ filters: DashboardFilters; loadedAt: number } | null>(null);
  const requestSequence = useRef(0);
  const realtimeTimer = useRef<number | undefined>(undefined);
  const { dateFrom, dateTo, diningMode, paymentMethod, paymentProviderId, staffId, branchId, granularity } = filters;
  const queryFilters = useMemo<DashboardFilters>(() => ({
    preset: 'custom', metric: 'revenue', dateFrom, dateTo, diningMode, paymentMethod, paymentProviderId, staffId, branchId, granularity,
  }), [dateFrom, dateTo, diningMode, paymentMethod, paymentProviderId, staffId, branchId, granularity]);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    const requestId = ++requestSequence.current;
    if (lastSnapshot.current?.filters === queryFilters) setIsRefreshing(true);
    else setIsLoading(true);

    try {
      const result = await getAdminDashboard(queryFilters);
      if (!mounted.current || requestId !== requestSequence.current) return;
      settledFilters.current = queryFilters;
      if (result.error) {
        setError(result.error.message || 'Unable to load the dashboard.');
        return;
      }
      setData(result.data);
      lastSnapshot.current = { filters: queryFilters, loadedAt: Date.now() };
      setLastUpdated(new Date());
      setError('');
    } catch (cause) {
      if (mounted.current && requestId === requestSequence.current) {
        settledFilters.current = queryFilters;
        setError(cause instanceof Error ? cause.message : 'Unable to load the dashboard.');
      }
    } finally {
      if (mounted.current && requestId === requestSequence.current) {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    }
  }, [enabled, queryFilters]);

  const setFilter = useCallback(<Key extends keyof DashboardFilters>(key: Key, value: DashboardFilters[Key]) => {
    setFilters(current => ({ ...current, [key]: value }));
  }, []);

  const setPreset = useCallback((preset: DashboardPreset) => {
    if (preset === 'custom') {
      setFilters(current => ({ ...current, preset }));
      return;
    }
    setFilters(current => ({ ...current, preset, ...getPresetDateRange(preset) }));
  }, []);

  useEffect(() => {
    mounted.current = true;
    if (!enabled) {
      ++requestSequence.current;
      setIsLoading(false);
      setIsRefreshing(false);
      return undefined;
    }
    const snapshot = lastSnapshot.current;
    if (!snapshot || snapshot.filters !== queryFilters || Date.now() - snapshot.loadedAt >= ADMIN_DASHBOARD_CONFIG.analyticsRefreshMs) void refresh();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh();
    }, ADMIN_DASHBOARD_CONFIG.analyticsRefreshMs);
    return () => {
      mounted.current = false;
      window.clearInterval(timer);
    };
  }, [enabled, queryFilters, refresh]);

  useEffect(() => {
    if (!enabled) return undefined;
    const unsubscribe = subscribeAdminDashboard(() => {
      window.clearTimeout(realtimeTimer.current);
      realtimeTimer.current = window.setTimeout(() => {
        if (document.visibilityState === 'visible') void refresh();
      }, ADMIN_DASHBOARD_CONFIG.realtimeDebounceMs);
    });
    return () => {
      window.clearTimeout(realtimeTimer.current);
      unsubscribe();
    };
  }, [enabled, refresh]);

  useEffect(() => () => window.clearTimeout(realtimeTimer.current), []);

  // A snapshot belongs to its query. Never pair another period's totals with
  // the newly selected filters, including the render before the effect starts.
  const matchesQuery = lastSnapshot.current?.filters === queryFilters;
  const hasSettledQuery = settledFilters.current === queryFilters;
  return {
    data: matchesQuery ? data : null,
    // Retain non-financial filter metadata so a pending query does not remove
    // the branch selector or its other choices. Totals remain query-bound.
    filterOptions: enabled ? data?.filterOptions : undefined,
    filterAccess: enabled ? data?.access : undefined,
    filters, setFilter, setPreset,
    isLoading: enabled && (isLoading || (!matchesQuery && !hasSettledQuery)),
    isRefreshing,
    error: hasSettledQuery ? error : '',
    lastUpdated: matchesQuery ? lastUpdated : null,
    refresh,
  };
}
