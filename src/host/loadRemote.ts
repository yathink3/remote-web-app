import type { LoadRemoteOptions, RemoteStatus } from '../types';
import { isValidRemoteUrl } from '../utils/shadowDomUtils';

const moduleLoadCache = new Map<string, 'ready' | Promise<any>>();

/**
 * Returns the current cached load status for a remote ES module URL.
 */
export function getRemoteStatus(url: string): RemoteStatus {
  const entry = moduleLoadCache.get(url);
  if (entry === 'ready') return 'ready';
  if (entry instanceof Promise) return 'loading';
  return 'idle';
}

/**
 * Clears one remote URL (or all cached remotes) from the module loader cache.
 */
export function clearRemoteCache(url?: string): void {
  if (url) {
    moduleLoadCache.delete(url);
  } else {
    moduleLoadCache.clear();
  }
}

/**
 * Dynamically imports an external ES module remote bundle with caching,
 * in-flight promise deduplication, URL validation, and retry-on-error.
 */
export function loadRemote(url: string, options: LoadRemoteOptions = {}): Promise<any> {
  if (!isValidRemoteUrl(url)) {
    return Promise.reject(new Error(`[remote-web-app] Invalid remote URL: "${url}"`));
  }

  const { timeoutMs, forceReload = false } = options;

  if (!forceReload) {
    const cached = moduleLoadCache.get(url);
    if (cached === 'ready') {
      return Promise.resolve();
    }
    if (cached instanceof Promise) {
      return cached;
    }
  }

  const importPromise = (import(/* @vite-ignore */ url) as Promise<any>)
    .then((mod) => {
      moduleLoadCache.set(url, 'ready');
      return mod;
    })
    .catch((err) => {
      moduleLoadCache.delete(url);
      throw err;
    });

  const trackedPromise =
    typeof timeoutMs === 'number' && timeoutMs > 0
      ? new Promise<any>((resolve, reject) => {
          const timer = setTimeout(() => {
            moduleLoadCache.delete(url);
            reject(new Error(`[remote-web-app] Timed out loading remote "${url}" after ${timeoutMs}ms`));
          }, timeoutMs);
          importPromise.then(
            (mod) => {
              clearTimeout(timer);
              resolve(mod);
            },
            (err) => {
              clearTimeout(timer);
              reject(err);
            }
          );
        })
      : importPromise;

  moduleLoadCache.set(url, trackedPromise);
  return trackedPromise;
}

export default loadRemote;
