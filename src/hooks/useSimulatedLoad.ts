import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Loading state for a screen backed by a prototype adapter: waits like a network read,
 * shows an error when Prototype tools inject a failure, and retries on demand.
 * Pass a stable `read` function. One read runs per attempt, also when React runs the effect twice
 * in development, so an injected failure is not used up by a run nobody listens to.
 */
export function useSimulatedLoad(read: () => Promise<void>, fallbackMessage: string) {
  const [state, setState] = useState<{ status: 'loading' | 'ready' | 'error'; message?: string }>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const pending = useRef<{ attempt: number; read: () => Promise<void>; promise: Promise<void> } | null>(null);
  useEffect(() => {
    let cancelled = false;
    if (pending.current?.attempt !== attempt || pending.current.read !== read) pending.current = { attempt, read, promise: read() };
    pending.current.promise.then(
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
