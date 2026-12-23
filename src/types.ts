/**
 * Loading lifecycle status for a remote ES module.
 */
export type RemoteStatus = 'idle' | 'loading' | 'ready' | 'error';

/**
 * Context passed to a framework mount adapter inside a remote custom element.
 */
export interface MountContext {
  /** ShadowRoot (or host HTMLElement when `shadowMode: false`) to render into. */
  container: ShadowRoot | HTMLElement;
  /** The host custom element node. */
  host: HTMLElement;
  /** Resolved props merged from HTML attributes, JS properties, and callbacks. */
  props: Record<string, any>;
  /** Parsed inline style object from the host `style` attribute. */
  style: Record<string, string>;
  /** Normalized class string including dark mode class when active. */
  className: string;
  /** Whether dark mode is currently active. */
  isDark: boolean;
  /** Pending external stylesheet `<link>` promises. */
  stylePromises: Promise<void>[];
  /** Update host loading state (`loading` attribute, `loading-change` event, `onLoadingChange`). */
  setLoading(isLoading: boolean): void;
}

/**
 * Lifecycle handle returned by a mount adapter.
 */
export interface MountedInstance {
  /** Called whenever attributes, properties, callbacks, styles, or dark mode change. */
  update?(context: MountContext): void;
  /** Called when the custom element disconnects and should tear down. */
  unmount?(): void;
}

/**
 * Framework-agnostic mount function.
 * Can return a `{ update, unmount }` lifecycle handle, a cleanup function, or void.
 */
export type MountFn = (context: MountContext) => MountedInstance | (() => void) | void;

/**
 * Framework-agnostic options for defining a remote custom element.
 */
export interface RemoteElementOptions {
  /** HTML attribute names observed and mapped to camelCase props. */
  attributes?: string[];
  /** Callback property names synced directly onto the custom element DOM node. */
  callbacks?: string[];
  /** Single inline CSS string or external stylesheet URL. */
  style?: string;
  /** Multiple inline CSS strings or external stylesheet URLs. */
  styles?: string[];
  /** Shadow DOM encapsulation mode, or `false` to render directly into light DOM. @default 'open' */
  shadowMode?: ShadowRootMode | false;
  /** Class name applied when dark mode is active. @default 'dark' */
  darkClass?: string;
  /** Attribute mirrored onto the host element when dark mode is active. @default 'data-dark' */
  darkAttribute?: string;
  /** Whether to sync dark mode from `document.documentElement` and host `class`. @default true */
  syncDarkMode?: boolean;
  /** Optional custom attribute value parser (defaults to JSON.parse with raw string fallback). */
  parseAttribute?: (value: string | null, attrName: string) => any;
}

/**
 * Definition of a single exposed remote custom element in `createRemoteRegistry`.
 */
export interface RemoteExposeDefinition extends RemoteElementOptions {
  /** Mount function for any framework (Vanilla, Vue, Svelte, Solid, React, etc.). */
  mount: MountFn;
}

/**
 * Configuration for creating a framework-agnostic remote registry (`exposes` mapping).
 */
export interface RemoteRegistryConfig {
  /** Unique name identifying this remote application (e.g. `'jeni'`). */
  name: string;
  /** Shared stylesheet URL(s) or inline CSS applied to every exposed element by default. */
  styles?: string[];
  /**
   * Relative CSS file name resolved against `document.currentScript.src` or `baseUrl`
   * (e.g. `'shared-styles.min.css'`).
   * Optional when using `remoteWebAppPlugin` from `remote-web-app/vite`, which auto-detects
   * the emitted CSS asset at build time and injects its file name automatically.
   */
  sharedCssFile?: string;
  /** Fallback base URL used when `document.currentScript.src` is unavailable (e.g. `import.meta.url`). */
  baseUrl?: string;
  /** Map of custom element tag names (e.g. `'my-widget'`) to mount functions or definitions. */
  exposes: Record<string, MountFn | RemoteExposeDefinition>;
}

/**
 * Resolved metadata for a single exposed remote element.
 */
export interface ExposedRemoteEntry {
  tagName: string;
  options: RemoteElementOptions;
}

/**
 * Returned handle from `createRemoteRegistry`.
 */
export interface RemoteRegistry {
  /** Name of the remote application. */
  readonly name: string;
  /** Resolved shared stylesheet URL (if `sharedCssFile` was provided). */
  readonly sharedCssUrl?: string;
  /** Registers all exposed custom elements with `customElements`. */
  register(): void;
  /** Returns all exposed entries and their resolved options. */
  getExposes(): ExposedRemoteEntry[];
  /** Returns the list of custom element tag names in this registry. */
  getTags(): string[];
}

/**
 * Configuration entry for a single remote in a host registry.
 */
export interface RemoteEntryConfig {
  /** Full HTTP(S) or relative URL of the remote ES module entry bundle. */
  url: string;
  /** Optional default props merged into every element mounted from this remote. */
  defaultProps?: Record<string, any>;
  /** Optional CSS class(es) added to every custom element from this remote. */
  className?: string;
}

/**
 * Framework-agnostic host registry configuration for a remote ES module URL.
 */
export interface HostRegistryConfig {
  /** Full HTTP(S) or relative URL of the remote ES module entry bundle. */
  url: string;
  /** Global default props merged into every mounted remote element. */
  defaultProps?: Record<string, any>;
  /** Global className appended to mounted custom element tags. */
  className?: string;
  /** Whether to mirror `document.documentElement` dark mode class onto the custom element. @default true */
  syncDarkMode?: boolean;
}

/**
 * Options for `mountRemote` (vanilla DOM host mounting).
 */
export interface MountRemoteOptions {
  /** Initial props and callbacks forwarded directly to the custom element DOM node. */
  props?: Record<string, any>;
  /** Inline CSS style properties or raw CSS text applied to the custom element. */
  style?: Partial<CSSStyleDeclaration> | Record<string, string> | string;
  /** CSS class names appended to the custom element. */
  className?: string;
  /** Whether to sync dark mode class from `document.documentElement`. @default true */
  syncDarkMode?: boolean;
  /** Optional callback fired whenever the remote module or element loading state changes. */
  onLoadingChange?: (isLoading: boolean) => void;
  /** Optional callback fired if loading the remote module fails. */
  onError?: (error: Error) => void;
  /** Timeout in milliseconds for loading the remote ES module. */
  timeoutMs?: number;
}

/**
 * Handle returned by `mountRemote` / `host.mount`.
 */
export interface RemoteMountHandle {
  /** The mounted custom element (null before the remote module finishes loading). */
  readonly element: HTMLElement | null;
  /** Current loading lifecycle status. */
  readonly status: RemoteStatus;
  /** Resolves once the remote module is loaded and element is appended to the container. */
  ready: Promise<HTMLElement>;
  /** Updates props, callbacks, style, or className on the mounted element. */
  update(nextProps: Record<string, any>): void;
  /** Removes the custom element and cleans up observers and property references. */
  unmount(): void;
}

/**
 * Options for `loadRemote`.
 */
export interface LoadRemoteOptions {
  /** Request timeout in milliseconds (rejects loader promise after timeout). */
  timeoutMs?: number;
  /** Force re-fetching even if cached as `'ready'`. @default false */
  forceReload?: boolean;
}

/**
 * Callbacks fired while injecting external stylesheets into a ShadowRoot or container.
 */
export interface StyleInjectionCallbacks {
  onUrlPending?: (promise: Promise<void>, linkTag: HTMLLinkElement) => void;
  onUrlResolved?: (linkTag: HTMLLinkElement, promise: Promise<void>) => void;
}
