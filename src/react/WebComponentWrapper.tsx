import {
  useState,
  useEffect,
  useRef,
  forwardRef,
  useImperativeHandle,
  type CSSProperties,
  type ForwardRefExoticComponent,
  type ReactNode,
  type RefAttributes,
} from 'react';
import type { HostRegistryConfig, RemoteEntryConfig } from '../types';
import { isDocumentDark, isValidRemoteUrl } from '../utils/shadowDomUtils';
import { useRemote } from './useRemote';

export interface WebComponentWrapperProps {
  /** Custom element HTML tag name (e.g. `'bhishma-chat-agent'`). */
  tag: string;
  /** URL of the remote ES module bundle to load. */
  remoteUrl: string;
  /** Whether loading is enabled. @default true */
  enabled?: boolean;
  /** Whether to show a loading overlay while loading. @default false */
  loadingOverlay?: boolean;
  /** Custom loader UI shown when `loadingOverlay` is true. */
  loadingComponent?: ReactNode;
  /** Optional fallback UI shown when loading fails. */
  errorComponent?: ReactNode | ((error: Error) => ReactNode);
  /** Inline styles on the custom element host node. */
  style?: CSSProperties;
  /** Class name(s) on the custom element host node. */
  className?: string;
  /** HTML class alias. */
  class?: string;
  /** Whether to sync dark mode from `document.documentElement`. @default true */
  syncDarkMode?: boolean;
  [key: string]: any;
}

export interface CreateWebComponentOptions {
  defaultProps?: Record<string, any>;
  loadingOverlay?: boolean;
  loadingComponent?: ReactNode;
  errorComponent?: ReactNode | ((error: Error) => ReactNode);
  className?: string;
  syncDarkMode?: boolean;
}

export interface ReactHostRegistryConfig extends HostRegistryConfig {
  loadingComponent?: ReactNode;
  remotes: Record<string, string | (RemoteEntryConfig & { loadingComponent?: ReactNode })>;
}

/**
 * React wrapper that loads a remote ES module and renders its custom element tag.
 */
export const WebComponentWrapper = forwardRef<HTMLElement, WebComponentWrapperProps>(
  (
    {
      tag: Tag,
      remoteUrl,
      enabled = true,
      loadingOverlay = false,
      loadingComponent,
      errorComponent,
      style,
      className,
      class: customClass,
      syncDarkMode = true,
      ...props
    },
    ref
  ) => {
    const elementRef = useRef<HTMLElement | null>(null);
    const prevKeysRef = useRef<string[]>([]);
    const [loading, setLoading] = useState(false);
    const [isDark, setIsDark] = useState(() => (syncDarkMode ? isDocumentDark() : false));

    const isUrlValid = isValidRemoteUrl(remoteUrl);
    const { status: remoteStatus, error: remoteError } = useRemote(remoteUrl, enabled && isUrlValid);

    useImperativeHandle(ref, () => elementRef.current as HTMLElement);

    useEffect(() => {
      if (!syncDarkMode || typeof document === 'undefined' || typeof MutationObserver === 'undefined') {
        return;
      }
      const root = document.documentElement;
      const sync = () => setIsDark(isDocumentDark());
      sync();
      const observer = new MutationObserver(sync);
      observer.observe(root, { attributes: true, attributeFilter: ['class', 'data-theme'] });
      return () => observer.disconnect();
    }, [syncDarkMode]);

    useEffect(() => {
      const el = elementRef.current as Record<string, any> | null;
      if (!el) return;

      if (loadingOverlay) {
        el.onLoadingChange = setLoading;
      }

      prevKeysRef.current.forEach((key) => {
        if (!(key in props)) {
          try {
            el[key] = null;
          } catch {}
        }
      });

      Object.entries(props).forEach(([key, val]) => {
        if (val !== undefined) {
          el[key] = val;
        }
      });

      prevKeysRef.current = Object.keys(props);
    });

    useEffect(
      () => () => {
        const el = elementRef.current as Record<string, any> | null;
        if (!el) return;
        if (loadingOverlay) el.onLoadingChange = null;
        prevKeysRef.current.forEach((key) => {
          try {
            el[key] = null;
          } catch {}
        });
      },
      [loadingOverlay]
    );

    if (!enabled || !isUrlValid || !Tag) return null;

    if (remoteStatus === 'error' && remoteError && errorComponent) {
      return <>{typeof errorComponent === 'function' ? errorComponent(remoteError) : errorComponent}</>;
    }

    const isLoading = loading || remoteStatus === 'loading';
    const CustomElementTag = Tag as any;
    const mergedClass = [isDark && 'dark', className, customClass].filter(Boolean).join(' ') || undefined;

    return (
      <>
        {isLoading && loadingOverlay && (loadingComponent ?? null)}
        {remoteStatus === 'ready' && (
          <CustomElementTag ref={elementRef} style={style} class={mergedClass} />
        )}
      </>
    );
  }
);

WebComponentWrapper.displayName = 'WebComponentWrapper';

/**
 * Factory creating a React component bound to a remote custom element tag.
 */
export function createWebComponent(
  tagName: string,
  remoteUrl: string,
  options: CreateWebComponentOptions = {}
): ForwardRefExoticComponent<Record<string, any> & RefAttributes<HTMLElement>> {
  const {
    defaultProps = {},
    loadingOverlay,
    loadingComponent,
    errorComponent,
    className: defaultClassName,
    syncDarkMode,
  } = options;

  const Component = forwardRef<HTMLElement, Record<string, any>>((props, ref) => {
    const mergedClassName = [defaultClassName, props.className].filter(Boolean).join(' ') || undefined;
    return (
      <WebComponentWrapper
        {...defaultProps}
        {...props}
        tag={tagName}
        remoteUrl={remoteUrl}
        ref={ref}
        loadingOverlay={props.loadingOverlay ?? loadingOverlay}
        loadingComponent={props.loadingComponent ?? loadingComponent}
        errorComponent={props.errorComponent ?? errorComponent}
        syncDarkMode={props.syncDarkMode ?? syncDarkMode}
        className={mergedClassName}
        style={{ ...defaultProps.style, ...props.style }}
      />
    );
  });

  Component.displayName = `RemoteWebComponent(${tagName})`;
  return Component;
}

/**
 * React convenience wrapper around `HostRegistryConfig` providing `createComponent('<remote>/<tag>')`.
 */
export function createReactHostRegistry(config: ReactHostRegistryConfig) {
  const remoteMap = new Map<string, RemoteEntryConfig & { loadingComponent?: ReactNode }>();
  Object.entries(config.remotes || {}).forEach(([name, entry]) => {
    remoteMap.set(name, typeof entry === 'string' ? { url: entry } : entry);
  });

  return {
    createComponent(remoteTagPath: string, options: CreateWebComponentOptions = {}) {
      const slashIdx = remoteTagPath.indexOf('/');
      if (slashIdx <= 0 || slashIdx === remoteTagPath.length - 1) {
        throw new Error(
          `[remote-web-app] Invalid remote path "${remoteTagPath}". Expected "<remoteName>/<tagName>".`
        );
      }
      const remoteName = remoteTagPath.slice(0, slashIdx);
      const tagName = remoteTagPath.slice(slashIdx + 1);
      const entry = remoteMap.get(remoteName);
      if (!entry) {
        throw new Error(
          `[remote-web-app] Unknown remote "${remoteName}". Registered remotes: ${Array.from(remoteMap.keys()).join(', ') || '(none)'}`
        );
      }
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
