import { useEffect, lazy, type ComponentType, type ReactNode } from 'react';
import type { ComponentSource, StyleInjectionCallbacks } from '../types';

/**
 * Converts kebab-case or CSS property names into camelCase (e.g. `'font-size'` -> `'fontSize'`).
 */
export const toCamelCase = (str: string): string =>
  str.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());

/**
 * Parses raw HTML attribute string values into JSON primitives/objects/arrays, falling back to the raw string.
 */
export const parseAttributeValue = (value: string | null): any => {
  if (value === null) return undefined;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
};

/**
 * Converts a native `CSSStyleDeclaration` into a plain camelCase style object.
 */
export const parseStyleDeclaration = (
  nativeStyles: CSSStyleDeclaration | null | undefined
): Record<string, string> => {
  const result: Record<string, string> = {};
  if (nativeStyles?.length) {
    for (let i = 0; i < nativeStyles.length; i++) {
      const key = nativeStyles[i];
      const value = nativeStyles.getPropertyValue(key);
      if (key && value) {
        result[toCamelCase(key)] = value.trim().replace(/^['"]|['"]$/g, '');
      }
    }
  }
  return result;
};

/**
 * Normalizes `style` / `styles` options into a unified string array.
 */
export const normalizeStylesOption = (options: { style?: string; styles?: string[] }): string[] => {
  if (options.styles) {
    return Array.isArray(options.styles) ? options.styles : [options.styles];
  }
  if (options.style) {
    return [options.style];
  }
  return [];
};

/**
 * Determines whether a style entry is an external stylesheet URL or inline CSS content.
 */
export const isStylesheetUrl = (styleItem: string): boolean => {
  if (typeof styleItem !== 'string') return false;
  const trimmed = styleItem.trim();
  if (trimmed.includes('{') || trimmed.includes('}') || trimmed.startsWith('/*')) return false;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return true;
  return (
    trimmed.startsWith('/') ||
    trimmed.startsWith('./') ||
    trimmed.startsWith('../') ||
    /\.css([?#]|$)/i.test(trimmed)
  );
};

/**
 * Validates whether a URL string is a valid HTTP(S) or relative module path.
 */
export const isValidRemoteUrl = (url: string | null | undefined): boolean => {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/') || trimmed.startsWith('./') || trimmed.startsWith('../')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

/**
 * Checks if `document.documentElement` currently indicates dark mode.
 */
export const isDocumentDark = (): boolean => {
  if (typeof document === 'undefined') return false;
  const root = document.documentElement;
  return (
    root.classList.contains('dark') ||
    root.classList.contains('theme-dark') ||
    root.getAttribute('data-theme') === 'dark'
  );
};

/**
 * Resolves a relative stylesheet file path against `document.currentScript.src` or a fallback `baseUrl`.
 */
export const resolveRelativeAssetUrl = (assetPath: string, baseUrl?: string): string => {
  if (typeof document !== 'undefined') {
    const scriptUrl = (document.currentScript as HTMLScriptElement | null)?.src;
    if (scriptUrl) {
      try {
        return new URL(assetPath, scriptUrl).href;
      } catch {}
    }
  }
  if (baseUrl) {
    try {
      return new URL(assetPath, baseUrl).href;
    } catch {}
  }
  return assetPath;
};

/**
 * Injects inline CSS strings or external stylesheet URLs into a `ShadowRoot`.
 */
export const injectStylesIntoShadowRoot = (
  root: ShadowRoot,
  styles: string[],
  callbacks?: StyleInjectionCallbacks
): void => {
  if (styles.length === 0) return;

  styles.forEach((styleItem) => {
    if (isStylesheetUrl(styleItem)) {
      const linkTag = document.createElement('link');
      linkTag.rel = 'stylesheet';
      linkTag.href = styleItem;

      const promise = new Promise<void>((resolve) => {
        const handleLoad = () => {
          (promise as any).status = 'resolved';
          callbacks?.onUrlResolved?.(linkTag, promise);
          resolve();
        };
        linkTag.addEventListener('load', handleLoad);
        linkTag.addEventListener('error', handleLoad);
      });
      (promise as any).status = 'pending';
      callbacks?.onUrlPending?.(promise, linkTag);
      root.appendChild(linkTag);
    } else if ('adoptedStyleSheets' in root && typeof CSSStyleSheet !== 'undefined') {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(styleItem);
      root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
    } else {
      const styleTag = document.createElement('style');
      styleTag.textContent = styleItem;
      root.appendChild(styleTag);
    }
  });
};

/**
 * Filters observed attributes down to custom prop attributes (excludes `style` and `class`).
 */
export const getObservedAttributes = (attributes: string[] = []): string[] =>
  attributes.filter((attr) => attr !== 'style' && attr !== 'class');

/**
 * Extracts resolved prop values for all configured attributes.
 */
export const extractAttributesToProps = (
  attributes: string[] = [],
  getPropValue: (attrName: string, key: string) => any
): Record<string, any> => {
  const props: Record<string, any> = {};
  attributes.forEach((attrName) => {
    if (attrName === 'style' || attrName === 'class') return;
    const key = toCamelCase(attrName);
    const val = getPropValue(attrName, key);
    if (val !== undefined) props[key] = val;
  });
  return props;
};

/**
 * Resolves a React component, `React.lazy` object, or dynamic-import loader into a `ComponentType`.
 */
export const resolveComponentSource = (input: ComponentSource): ComponentType<any> => {
  if (input && typeof input === 'object' && (input as any).$$typeof === Symbol.for('react.lazy')) {
    return input as ComponentType<any>;
  }
  if (typeof input === 'function' && !(input as any).prototype?.isReactComponent) {
    const fnStr = input.toString();
    if (
      input.length === 0 &&
      (fnStr.includes('import(') ||
        fnStr.includes('.then(') ||
        fnStr.includes('__vitePreload') ||
        fnStr.includes('__rollup'))
    ) {
      return lazy(async () => {
        const mod = await (input as () => Promise<any>)();
        return mod && 'default' in mod ? mod : { default: mod };
      });
    }
  }
  return input as ComponentType<any>;
};

/**
 * Safely triggers internal initialization of lazy/preloaded React payload objects if present.
 */
export const initializeLazyComponentPayload = (resolvedComponent: any): void => {
  if (
    resolvedComponent &&
    typeof resolvedComponent === 'object' &&
    '_init' in resolvedComponent &&
    '_payload' in resolvedComponent
  ) {
    try {
      resolvedComponent._init(resolvedComponent._payload);
    } catch {}
  }
};

export interface StylesheetSuspenseProps {
  promises: Promise<void>[];
}

/**
 * Suspends React rendering until all pending shadow stylesheet `<link>` promises resolve.
 */
export const StylesheetSuspense = ({ promises }: StylesheetSuspenseProps): null => {
  for (const promise of promises) {
    if ((promise as any).status === 'pending') throw promise;
  }
  return null;
};

export interface HostWithLoadingState {
  setLoadingState(isLoading: boolean): void;
}

export interface StateNotifierProps {
  host: HostWithLoadingState;
  loading: boolean;
  fallback?: ReactNode;
}

/**
 * Notifies the custom element host whenever Suspense loading state transitions.
 */
export const StateNotifier = ({ host, loading, fallback }: StateNotifierProps) => {
  useEffect(() => {
    host.setLoadingState(loading);
  }, [host, loading]);
  return <>{fallback ?? null}</>;
};
