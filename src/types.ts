import type { ComponentType, CSSProperties, ReactNode } from 'react';

/**
 * A React component or lazy dynamic-import loader function.
 */
export type ComponentSource =
  | ComponentType<any>
  | (() => Promise<{ default: ComponentType<any> } | ComponentType<any>>);

/**
 * Loading lifecycle status for a remote ES module.
 */
export type RemoteStatus = 'idle' | 'loading' | 'ready' | 'error';

/**
 * Options controlling how a React component is exposed as a Shadow DOM custom element.
 */
export interface WebComponentOptions {
  /** HTML attribute names observed and mapped to camelCase React props. */
  attributes?: string[];
  /** Callback property names synced directly onto the custom element DOM node. */
  callbacks?: string[];
  /** Single inline CSS string or external stylesheet URL. */
  style?: string;
  /** Multiple inline CSS strings or external stylesheet URLs. */
  styles?: string[];
  /** Optional React fallback rendered while lazy component or stylesheets load. */
  fallback?: ReactNode;
  /** Shadow DOM encapsulation mode. @default 'open' */
  shadowMode?: ShadowRootMode;
  /** Optional class added to the internal portal wrapper when dark mode is active. @default 'dark' */
  darkClass?: string;
  /**
   * Optional theme attribute mirrored on the host element when dark mode is active.
   * @default 'data-dark'
   */
  darkAttribute?: string;
  /**
   * Whether to sync dark mode from `document.documentElement` and host `class`.
   * @default true
   */
  syncDarkMode?: boolean;
}

/**
 * Definition of a single exposed remote component in a remote registry manifest.
 */
export interface RemoteExposeDefinition extends WebComponentOptions {
  /** React component or dynamic import loader function. */
  component: ComponentSource;
}

/**
 * Configuration for creating a remote registry (`exposes` mapping).
 */
export interface RemoteRegistryConfig {
  /** Unique name identifying this remote application (e.g. 'jeni'). */
  name: string;
  /** Shared stylesheet URL(s) or inline CSS applied to every exposed component by default. */
  styles?: string[];
  /**
   * Relative CSS file name resolved against `document.currentScript.src` or `baseUrl`
   * (e.g. `'bhishma-shared-agent-styles.min.css'`).
   */
  sharedCssFile?: string;
  /** Fallback base URL used when `document.currentScript.src` is unavailable (e.g. `import.meta.url`). */
  baseUrl?: string;
  /** Map of custom element tag names (e.g. `'bhishma-chat-agent'`) to component definitions. */
  exposes: Record<string, ComponentSource | RemoteExposeDefinition>;
}

/**
 * Resolved metadata for a single exposed remote component.
 */
export interface ExposedRemoteEntry {
  tagName: string;
  options: WebComponentOptions;
}

/**
 * Returned handle from `createRemoteRegistry`.
 */
export interface RemoteRegistry {
  /** Name of the remote application. */
  readonly name: string;
  /** Resolved shared stylesheet URL (if `sharedCssFile` was provided). */
  readonly sharedCssUrl?: string;
  /** Register all exposed custom elements with `customElements`. */
  register(): void;
  /** Returns all exposed entries and their resolved options. */
  getExposes(): ExposedRemoteEntry[];
  /** Returns the list of registered custom element tag names. */
  getTags(): string[];
}

/**
 * Configuration entry for a single remote in a host registry.
 */
export interface RemoteEntryConfig {
  /** Full HTTP(S) or relative URL of the remote ES module entry bundle. */
  url: string;
  /** Optional default props merged into every component loaded from this remote. */
  defaultProps?: Record<string, any>;
  /** Optional custom loading component for this remote. */
  loadingComponent?: ReactNode;
  /** Optional CSS class(es) added to every custom element from this remote. */
  className?: string;
}

/**
 * Host registry configuration (Module-Federation-style `remotes` map).
 */
export interface HostRegistryConfig {
  /** Map of remote names (e.g. `'jeni'`) to their URL string or `RemoteEntryConfig`. */
  remotes: Record<string, string | RemoteEntryConfig>;
  /** Global default props merged into every remote component (e.g. `{ clientToken, user }`). */
  defaultProps?: Record<string, any>;
  /** Global loading component shown when `loadingOverlay` is enabled. */
  loadingComponent?: ReactNode;
  /** Global className appended to rendered custom element tags (e.g. `'theme-swacch'`). */
  className?: string;
  /** Whether to mirror `document.documentElement` dark mode class onto the custom element. @default true */
  syncDarkMode?: boolean;
}

/**
 * Props accepted by `WebComponentWrapper`.
 */
export interface WebComponentWrapperProps {
  /** Custom element HTML tag name (e.g. `'bhishma-chat-agent'`). */
  tag: string;
  /** URL of the remote ES module bundle to load. */
  remoteUrl: string;
  /** Whether loading of the remote module is enabled. @default true */
  enabled?: boolean;
  /** Whether to render a loading overlay while the remote or its shadow styles load. @default false */
  loadingOverlay?: boolean;
  /** Custom loader UI shown while loading when `loadingOverlay` is true. */
  loadingComponent?: ReactNode;
  /** Optional fallback UI shown if the remote fails to load. */
  errorComponent?: ReactNode | ((error: Error) => ReactNode);
  /** Inline CSS styles applied to the custom element host node. */
  style?: CSSProperties;
  /** CSS class names applied to the custom element host node. */
  className?: string;
  /** HTML class attribute alias. */
  class?: string;
  /** Whether to sync dark mode class from `document.documentElement`. @default true */
  syncDarkMode?: boolean;
  /** Arbitrary props and callback functions forwarded directly to DOM element properties. */
  [key: string]: any;
}

/**
 * Options for `createWebComponent`.
 */
export interface CreateWebComponentOptions {
  /** Default props baked into the returned React component. */
  defaultProps?: Record<string, any>;
  /** Default loading overlay toggle. */
  loadingOverlay?: boolean;
  /** Default loading UI component. */
  loadingComponent?: ReactNode;
  /** Default error UI component. */
  errorComponent?: ReactNode | ((error: Error) => ReactNode);
  /** Default class name appended to the custom element. */
  className?: string;
  /** Default dark mode sync behavior. @default true */
  syncDarkMode?: boolean;
}

/**
 * Options for `loadRemote`.
 */
export interface LoadRemoteOptions {
  /** Request timeout in milliseconds (does not abort fetch, rejects loader promise). */
  timeoutMs?: number;
  /** Force re-fetching even if cached as `'ready'`. @default false */
  forceReload?: boolean;
}

/**
 * Callbacks fired while injecting external stylesheets into a ShadowRoot.
 */
export interface StyleInjectionCallbacks {
  onUrlPending?: (promise: Promise<void>, linkTag: HTMLLinkElement) => void;
  onUrlResolved?: (linkTag: HTMLLinkElement, promise: Promise<void>) => void;
}
