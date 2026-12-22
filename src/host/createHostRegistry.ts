import type {
  HostRegistryConfig,
  LoadRemoteOptions,
  MountRemoteOptions,
  RemoteEntryConfig,
  RemoteMountHandle,
  RemoteStatus,
} from '../types';
import { getRemoteStatus, loadRemote } from './loadRemote';
import { mountRemote } from './mountRemote';

export interface HostRegistry {
  /** Returns the resolved URL for a registered remote name. */
  getUrl(remoteName: string): string | undefined;
  /** Returns the full entry configuration for a registered remote name. */
  getEntry(remoteName: string): RemoteEntryConfig | undefined;
  /** Returns the list of registered remote names. */
  getRemotes(): string[];
  /** Returns the current loading status for a registered remote. */
  getStatus(remoteName: string): RemoteStatus;
  /** Preloads a registered remote ES module bundle. */
  load(remoteName: string, options?: LoadRemoteOptions): Promise<any>;
  /**
   * Mounts a remote custom element into any DOM container using Module-Federation-style
   * `"<remoteName>/<tagName>"` syntax (e.g. `'jeni/bhishma-chat-agent'`).
   */
  mount(
    container: HTMLElement,
    remoteTagPath: string,
    options?: MountRemoteOptions
  ): RemoteMountHandle;
}

function normalizeRemoteEntry(entry: string | RemoteEntryConfig): RemoteEntryConfig {
  return typeof entry === 'string' ? { url: entry } : entry;
}

/**
 * Creates a framework-agnostic Module-Federation-style host registry
 * mapping remote names to ES module URLs.
 */
export function createHostRegistry(config: HostRegistryConfig): HostRegistry {
  const remoteMap = new Map<string, RemoteEntryConfig>();
  Object.entries(config.remotes || {}).forEach(([name, entry]) => {
    remoteMap.set(name, normalizeRemoteEntry(entry));
  });

  const requireEntry = (remoteName: string): RemoteEntryConfig => {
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

    getEntry(remoteName: string): RemoteEntryConfig | undefined {
      return remoteMap.get(remoteName);
    },

    getRemotes(): string[] {
      return Array.from(remoteMap.keys());
    },

    getStatus(remoteName: string): RemoteStatus {
      const url = remoteMap.get(remoteName)?.url;
      return url ? getRemoteStatus(url) : 'idle';
    },

    load(remoteName: string, options?: LoadRemoteOptions): Promise<any> {
      const entry = requireEntry(remoteName);
      return loadRemote(entry.url, options);
    },

    mount(
      container: HTMLElement,
      remoteTagPath: string,
      options: MountRemoteOptions = {}
    ): RemoteMountHandle {
      const slashIdx = remoteTagPath.indexOf('/');
      if (slashIdx <= 0 || slashIdx === remoteTagPath.length - 1) {
        throw new Error(
          `[remote-web-app] Invalid remote path "${remoteTagPath}". Expected "<remoteName>/<tagName>".`
        );
      }

      const remoteName = remoteTagPath.slice(0, slashIdx);
      const tagName = remoteTagPath.slice(slashIdx + 1);
      const entry = requireEntry(remoteName);

      const mergedClassName = [config.className, entry.className, options.className]
        .filter(Boolean)
        .join(' ') || undefined;

      return mountRemote(container, tagName, entry.url, {
        ...options,
        syncDarkMode: options.syncDarkMode ?? config.syncDarkMode,
        className: mergedClassName,
        props: {
          ...config.defaultProps,
          ...entry.defaultProps,
          ...options.props,
        },
      });
    },
  };
}

export default createHostRegistry;
