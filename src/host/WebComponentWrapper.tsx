import { useState, useEffect, useRef, forwardRef, useImperativeHandle } from 'react';
import type { WebComponentWrapperProps } from '../types';
import { isDocumentDark, isValidRemoteUrl } from '../utils/shadowDomUtils';
import { useRemote } from './useRemote';

/**
 * Renders a remote custom element tag inside a React host app.
 *
 * Handles:
 * 1. Dynamic loading of the remote ES module bundle via `useRemote`.
 * 2. Forwarding props, objects, arrays, and callbacks directly onto DOM properties.
 * 3. Cleaning up removed props on re-render and unmounting cleanly.
 * 4. Optional loading overlay driven by both module load and `onLoadingChange`.
 * 5. Dark mode class syncing with `document.documentElement`.
 * 6. Ref forwarding to the underlying custom element DOM node.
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

    // Sync props directly to custom element DOM properties on render
    useEffect(() => {
      const el = elementRef.current as Record<string, any> | null;
      if (!el) return;

      if (loadingOverlay) {
        el.onLoadingChange = setLoading;
      }

      const prevKeys = prevKeysRef.current;
      prevKeys.forEach((key) => {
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

    // Clean up on unmount
    useEffect(
      () => () => {
        const el = elementRef.current as Record<string, any> | null;
        if (!el) return;
        if (loadingOverlay) {
          el.onLoadingChange = null;
        }
        prevKeysRef.current.forEach((key) => {
          try {
            el[key] = null;
          } catch {}
        });
      },
      [loadingOverlay]
    );

    if (!enabled || !isUrlValid || !Tag) {
      return null;
    }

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

export default WebComponentWrapper;
