import { useState, useEffect } from 'react';
import type { RemoteStatus } from '../types';
import { isValidRemoteUrl } from '../utils/shadowDomUtils';
import { getRemoteStatus, loadRemote } from '../host/loadRemote';

export interface UseRemoteResult {
  status: RemoteStatus;
  error: Error | null;
}

/**
 * React hook to dynamically load an external ES module remote bundle.
 */
export function useRemote(url: string, enabled = true): UseRemoteResult {
  const isEnabled = Boolean(enabled && isValidRemoteUrl(url));
  const [status, setStatus] = useState<RemoteStatus>(() => {
    if (!isEnabled) return 'idle';
    const current = getRemoteStatus(url);
    return current === 'ready' ? 'ready' : 'loading';
  });
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    if (!isEnabled) {
      setStatus('idle');
      setError(null);
      return;
    }

    if (getRemoteStatus(url) === 'ready') {
      setStatus('ready');
      setError(null);
      return;
    }

    let cancelled = false;
    setStatus('loading');
    setError(null);

    loadRemote(url)
      .then(() => {
        if (!cancelled) {
          setStatus('ready');
        }
      })
      .catch((err) => {
        console.error(`[remote-web-app] Failed to load remote from ${url}:`, err);
        if (!cancelled) {
          setError(err instanceof Error ? err : new Error(String(err)));
          setStatus('error');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [url, isEnabled]);

  return { status, error };
}

export default useRemote;
