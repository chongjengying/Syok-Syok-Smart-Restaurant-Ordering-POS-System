import { apiRequest } from '../infrastructure/supabase/functionsClient';
import type { ApiResult } from '../types/api';
import type { SystemHealth } from '../types/systemHealth';

export function fetchSystemHealth(signal?: AbortSignal, force = false) {
  return apiRequest('system-health', { signal, timeoutMs: 12_000, query: force ? { refresh: 'true' } : undefined }) as Promise<ApiResult<SystemHealth>>;
}
