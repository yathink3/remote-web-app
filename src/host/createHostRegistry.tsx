import type { ForwardRefExoticComponent, RefAttributes } from 'react';
import type {
  CreateWebComponentOptions,
  HostRegistryConfig,
  LoadRemoteOptions,
  RemoteEntryConfig,
  RemoteStatus,
} from '../types';
import { getRemoteStatus, loadRemote } from './loadRemote';
import { createWebComponent } from './createWebComponent';

export interface HostRegistry {
  /** Returns the resolved URL for a registered remote name. */
  getUrl(remoteName: string): string | undefined;
  /** Returns the list of registered remote names. */
  getRemotes(): string[];
  /** Returns the current loading status for a registered remote. */
  getStatus(remoteName: string): RemoteStatus;
  /** Preloads a registered remote ES module bundle. */
  load(remoteName: string, options?: LoadRemoteOptions): Promise<any>;
  /**
   * Creates a React component referencing a remote tag using Module-Federation-style
   * `"<remoteName>/<tagName>"` syntax (e.g. `'jeni/bhishma-chat-agent'`).
   */
  createComponent(
    remoteTagPath: string,
    options?: CreateWebComponentOptions
  ): ForwardRefExoticComponent<Record<string, any> & RefAttributes<HTMLElement>>;
}

function normalizeRemoteEntry(entry: string | RemoteEntryConfig): RemoteEntryConfig {
  return typeof entry === 'string' ? { url: entry } : entry;
}

/**
 * Creates a Module-Federation-style host registry mapping remote names to ES module URLs.
 *
 * @example
 * ```tsx
 * import { createHostRegistry } from 'remote-web-app/host';
 *
 * export const host = createHostRegistry({
 *   remotes: {
 *     jeni: {
 *       url: process.env.BASE_JENI_URL,
 *       className: 'theme-swacch',
 *     },
 *   },
 *   loadingComponent: <Loader />,
 * });
 *
 * export const JeniChatAgent = host.createComponent('jeni/bhishma-chat-agent', {
 *   loadingOverlay: true,
 *   defaultProps: { agentName: 'Jeni' },
 * });
 * ```
 */
export function createHostRegistry(config: HostRegistryConfig): HostRegistry {
  const remoteMap = new Map<string, RemoteEntryConfig>();
  Object.entries(config.remotes || {}).forEach(([name, entry]) => {
    remoteMap.set(name, normalizeRemoteEntry(entry));
  });

  const getEntry = (remoteName: string): RemoteEntryConfig => {
    const entry = remoteMap.get(remoteName);
    if (!entry) {
      throw new Error(
        `[remote-web-app] Unknown remote "${remoteName}". Registered remotes: ${Array.from(remoteMap.keys()).join(', ') || '(none)'}`
      );
    }
    return entry;
  };

  return {
    getUrl(remoteName: string): string | undefined {
      return remoteMap.get(remoteName)?.url;
    },

    getRemotes(): string[] {
      return Array.from(remoteMap.keys());
    },

    getStatus(remoteName: string): RemoteStatus {
      const url = remoteMap.get(remoteName)?.url;
      return url ? getRemoteStatus(url) : 'idle';
    },

    load(remoteName: string, options?: LoadRemoteOptions): Promise<any> {
      const entry = getEntry(remoteName);
      return loadRemote(entry.url, options);
    },

    createComponent(remoteTagPath: string, options: CreateWebComponentOptions = {}) {
      const slashIdx = remoteTagPath.indexOf('/');
      if (slashIdx <= 0 || slashIdx === remoteTagPath.length - 1) {
        throw new Error(
          `[remote-web-app] Invalid remote path "${remoteTagPath}". Expected "<remoteName>/<tagName>".`
        );
      }

      const remoteName = remoteTagPath.slice(0, slashIdx);
      const tagName = remoteTagPath.slice(slashIdx + 1);
      const entry = getEntry(remoteName);

      const mergedClassName = [config.className, entry.className, options.className]
        .filter(Boolean)
        .join(' ') || undefined;

      return createWebComponent(tagName, entry.url, {
        loadingOverlay: options.loadingOverlay,
        loadingComponent: options.loadingComponent ?? entry.loadingComponent ?? config.loadingComponent,
        errorComponent: options.errorComponent,
        syncDarkMode: options.syncDarkMode ?? config.syncDarkMode,
        className: mergedClassName,
        defaultProps: {
          ...config.defaultProps,
          ...entry.defaultProps,
          ...options.defaultProps,
        },
      });
    },
  };
}

export default createHostRegistry;
