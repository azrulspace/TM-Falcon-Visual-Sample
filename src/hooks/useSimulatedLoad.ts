import { useCallback, useEffect, useState } from 'react';

/**
 * Loading state for a screen backed by a prototype adapter: waits like a network read,
 * shows an error when Prototype tools inject a failure, and retries on demand.
 * Pass a stable `read` function.
 */
export function useSimulatedLoad(read: () => Promise<void>, fallbackMessage: string) {
  const [state, setState] = useState<{ status: 'loading' | 'ready' | 'error'; message?: string }>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    read().then(
      () => !cancelled && setState({ status: 'ready' }),
      (error: unknown) => !cancelled && setState({ status: 'error', message: error instanceof Error ? error.message : fallbackMessage }),
    );
    return () => {
      cancelled = true;
    };
  }, [attempt, read, fallbackMessage]);
  const retry = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((value) => value + 1);
  }, []);
  return { ...state, retry };
}
