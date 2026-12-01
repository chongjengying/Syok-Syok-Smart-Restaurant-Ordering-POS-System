const failureStatuses = new Set(['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED']);

export interface RealtimeRecoveryResult {
  connected: boolean;
  failed: boolean;
  shouldRefetch: boolean;
}

/** Refetch after every successful subscription, including the first. Changes
 * can occur between the initial read and the channel becoming subscribed. */
export function createRealtimeRecoveryTracker() {
  return (status: string): RealtimeRecoveryResult => {
    const connected = status === 'SUBSCRIBED';
    return {
      connected,
      failed: failureStatuses.has(status),
      shouldRefetch: connected,
    };
  };
}
