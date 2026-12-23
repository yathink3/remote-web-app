import type {
  HostRegistryConfig,
  LoadRemoteOptions,
  MountRemoteOptions,
  RemoteMountHandle,
  RemoteStatus,
} from '../types.js';
import { getRemoteStatus, loadRemote } from './loadRemote.js';
import { mountRemote } from './mountRemote.js';

export interface HostRegistry {
  /** Returns the configured remote ES module URL. */
  getUrl(): string;
  /** Returns the current loading status for the remote ES module. */
  getStatus(): RemoteStatus;
  /** Preloads the remote ES module bundle. */
  load(options?: LoadRemoteOptions): Promise<any>;
  /** Mounts a remote custom element tag into any DOM container. */
  mount(
    container: HTMLElement,
    tagName: string,
    options?: MountRemoteOptions
  ): RemoteMountHandle;
}

/**
 * Creates a framework-agnostic host registry bound to a remote ES module URL.
 */
export function createHostRegistry(config: HostRegistryConfig): HostRegistry {
  const { url, className, defaultProps, syncDarkMode } = config;

  return {
    getUrl(): string {
      return url;
    },

    getStatus(): RemoteStatus {
      return getRemoteStatus(url);
    },

    load(options?: LoadRemoteOptions): Promise<any> {
      return loadRemote(url, options);
    },

    mount(
      container: HTMLElement,
      tagName: string,
      options: MountRemoteOptions = {}
    ): RemoteMountHandle {
      const mergedClassName = [className, options.className]
        .filter(Boolean)
        .join(' ') || undefined;

      return mountRemote(container, tagName, url, {
        ...options,
        syncDarkMode: options.syncDarkMode ?? syncDarkMode,
        className: mergedClassName,
        props: {
          ...defaultProps,
          ...options.props,
        },
      });
    },
  };
}

export default createHostRegistry;
