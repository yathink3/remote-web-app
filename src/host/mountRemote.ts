import type { MountRemoteOptions, RemoteMountHandle, RemoteStatus } from '../types';
import { isDocumentDark } from '../utils/shadowDomUtils';
import { loadRemote } from './loadRemote';

function applyStyleToElement(
  el: HTMLElement,
  style: MountRemoteOptions['style']
): void {
  if (!style) return;
  if (typeof style === 'string') {
    el.style.cssText = style;
  } else {
    Object.assign(el.style, style);
  }
}

/**
 * Framework-agnostic host helper that loads a remote ES module, creates its custom element,
 * mounts it into `container`, syncs props/callbacks/dark mode, and returns an `{ update, unmount }` handle.
 */
export function mountRemote(
  container: HTMLElement,
  tagName: string,
  remoteUrl: string,
  options: MountRemoteOptions = {}
): RemoteMountHandle {
  let element: HTMLElement | null = null;
  let status: RemoteStatus = 'loading';
  let disposed = false;
  let currentProps: Record<string, any> = { ...(options.props || {}) };
  let currentClassName = options.className || '';
  const syncDarkMode = options.syncDarkMode !== false;
  let docObserver: MutationObserver | null = null;
  let prevPropKeys: string[] = [];

  const syncClass = (el: HTMLElement) => {
    const isDark = syncDarkMode ? isDocumentDark() : false;
    el.className = [isDark && 'dark', currentClassName].filter(Boolean).join(' ');
  };

  const syncProps = (el: HTMLElement, props: Record<string, any>) => {
    const target = el as Record<string, any>;
    prevPropKeys.forEach((key) => {
      if (!(key in props)) {
        try {
          target[key] = null;
        } catch {}
      }
    });
    Object.entries(props).forEach(([key, val]) => {
      if (val !== undefined) {
        target[key] = val;
      }
    });
    prevPropKeys = Object.keys(props);
  };

  options.onLoadingChange?.(true);

  const ready = loadRemote(remoteUrl, { timeoutMs: options.timeoutMs })
    .then(() => {
      if (disposed) {
        throw new Error(`[remote-web-app] Mount for "${tagName}" was unmounted before loading finished.`);
      }

      const el = document.createElement(tagName);
      if (options.onLoadingChange) {
        (el as any).onLoadingChange = options.onLoadingChange;
      }
      syncClass(el);
      applyStyleToElement(el, options.style);
      syncProps(el, currentProps);

      if (syncDarkMode && typeof document !== 'undefined' && typeof MutationObserver !== 'undefined') {
        docObserver = new MutationObserver(() => syncClass(el));
        docObserver.observe(document.documentElement, {
          attributes: true,
          attributeFilter: ['class', 'data-theme'],
        });
      }

      container.appendChild(el);
      element = el;
      status = 'ready';
      options.onLoadingChange?.(false);
      return el;
    })
    .catch((err) => {
      if (!disposed) {
        status = 'error';
        const error = err instanceof Error ? err : new Error(String(err));
        options.onLoadingChange?.(false);
        options.onError?.(error);
      }
      throw err;
    });

  return {
    get element() {
      return element;
    },
    get status() {
      return status;
    },
    ready,
    update(nextProps: Record<string, any>) {
      if (disposed) return;
      const { className, style, ...rest } = nextProps;
      if (className !== undefined) {
        currentClassName = className || '';
      }
      currentProps = { ...currentProps, ...rest };
      if (element) {
        if (className !== undefined) syncClass(element);
        if (style !== undefined) applyStyleToElement(element, style);
        syncProps(element, currentProps);
      }
    },
    unmount() {
      disposed = true;
      docObserver?.disconnect();
      docObserver = null;
      if (element) {
        const el = element as Record<string, any>;
        if (options.onLoadingChange) {
          el.onLoadingChange = null;
        }
        prevPropKeys.forEach((key) => {
          try {
            el[key] = null;
          } catch {}
        });
        element.remove();
        element = null;
      }
      prevPropKeys = [];
      status = 'idle';
    },
  };
}

export default mountRemote;
