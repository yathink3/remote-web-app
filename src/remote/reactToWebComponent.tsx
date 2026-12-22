import { Suspense } from 'react';
import ReactDOM from 'react-dom/client';
import type { ComponentSource, WebComponentOptions } from '../types';
import {
  toCamelCase,
  parseAttributeValue,
  parseStyleDeclaration,
  normalizeStylesOption,
  injectStylesIntoShadowRoot,
  getObservedAttributes,
  extractAttributesToProps,
  resolveComponentSource,
  initializeLazyComponentPayload,
  StylesheetSuspense,
  StateNotifier,
  isDocumentDark,
} from '../utils/shadowDomUtils';

/**
 * Registers a React component (or lazy dynamic-import loader) as a Shadow DOM Custom Element.
 *
 * Mirrors the remote export pattern used in Shadow-DOM microfrontends:
 * - Maps HTML attributes (kebab-case) to camelCase React props with automatic JSON parsing.
 * - Exposes JS property getters/setters for complex objects, arrays, and callbacks.
 * - Supports inline CSS (`adoptedStyleSheets` / `<style>`) and external `.css` URLs (`<link>`) with Suspense.
 * - Mirrors dark mode state from `document.documentElement` and host classes.
 * - Emits `loading-change` CustomEvents and supports `onLoadingChange`.
 */
export function reactToWebComponent(
  tagName: string,
  componentOrLoader: ComponentSource,
  options: WebComponentOptions = {}
): void {
  if (typeof window === 'undefined' || typeof customElements === 'undefined') {
    return;
  }

  if (customElements.get(tagName)) {
    return;
  }

  const ResolvedComponent = resolveComponentSource(componentOrLoader);
  const shadowMode: ShadowRootMode = options.shadowMode ?? 'open';
  const darkClass = options.darkClass ?? 'dark';
  const darkAttribute = options.darkAttribute ?? 'data-dark';
  const syncDarkMode = options.syncDarkMode !== false;

  class ReactWebComponent extends HTMLElement {
    private root: ShadowRoot;
    private reactRoot: ReactDOM.Root | null = null;
    private stylesApplied = false;
    private pendingStylesheetsCount = 0;
    private stylePromises: Promise<void>[] = [];
    private _isLoading = false;
    private _onLoadingChangeFn?: ((isLoading: boolean) => void) | null = null;
    private _callbacks: Record<string, Function> = {};
    private _propValues: Record<string, any> = {};
    private _parsedStyle: Record<string, string> = {};
    private _className = '';
    private _isDark = false;
    private domObserver: MutationObserver | null = null;
    private docObserver: MutationObserver | null = null;

    get loading(): boolean {
      return this._isLoading;
    }
    set loading(val: boolean) {
      this.setLoadingState(Boolean(val));
    }

    get onLoadingChange(): ((isLoading: boolean) => void) | null | undefined {
      return this._onLoadingChangeFn;
    }
    set onLoadingChange(fn: ((isLoading: boolean) => void) | null | undefined) {
      this._onLoadingChangeFn = fn;
      if (typeof fn === 'function') {
        fn(this._isLoading);
      }
    }

    public setLoadingState(isLoading: boolean): void {
      if (this._isLoading === isLoading && !isLoading && !this.hasAttribute('loading')) return;
      this._isLoading = isLoading;
      if (isLoading) {
        this.setAttribute('loading', 'true');
      } else {
        this.removeAttribute('loading');
      }
      this.dispatchEvent(
        new CustomEvent('loading-change', {
          detail: { loading: isLoading },
          bubbles: true,
          composed: true,
        })
      );
      this._onLoadingChangeFn?.(isLoading);
    }

    constructor() {
      super();
      this.root = this.attachShadow({ mode: shadowMode });
      this.initializeCallbacks();
      this.initializeAttributeProperties();
    }

    private initializeCallbacks(): void {
      (options.callbacks || []).forEach((callbackName) => {
        if (callbackName === 'onLoadingChange') return;
        Object.defineProperty(this, callbackName, {
          get: () => this._callbacks[callbackName],
          set: (fn: Function) => {
            if (typeof fn !== 'function' && fn != null) {
              console.warn(
                `[${tagName}] Expected a function for callback "${callbackName}", received:`,
                typeof fn
              );
            }
            this._callbacks[callbackName] = fn;
            if (this.reactRoot) this.renderComponent();
          },
          configurable: true,
          enumerable: true,
        });
      });
    }

    private getPropValue(attrName: string, key: string): any {
      if (key in this._propValues) return this._propValues[key];
      return parseAttributeValue(this.getAttribute(attrName));
    }

    private initializeAttributeProperties(): void {
      (options.attributes || []).forEach((attrName) => {
        if (attrName === 'style' || attrName === 'class') return;
        const key = toCamelCase(attrName);
        Object.defineProperty(this, key, {
          get: () => this.getPropValue(attrName, key),
          set: (newValue: any) => {
            this._propValues[key] = newValue;
            if (this.reactRoot) this.renderComponent();
          },
          configurable: true,
          enumerable: true,
        });
      });
    }

    static get observedAttributes(): string[] {
      return getObservedAttributes(options.attributes);
    }

    connectedCallback(): void {
      if (!this.reactRoot) {
        this.reactRoot = ReactDOM.createRoot(this.root as unknown as HTMLElement);
      }

      this.applyStyles();
      this.syncNativeStyleObject();
      this.syncNativeClass();
      this.observeMutations();

      if (
        this.pendingStylesheetsCount > 0 ||
        (ResolvedComponent &&
          typeof ResolvedComponent === 'object' &&
          (ResolvedComponent as any).$$typeof === Symbol.for('react.lazy'))
      ) {
        this.setLoadingState(true);
      }

      this.renderComponent();
    }

    attributeChangedCallback(_name: string, oldValue: string | null, newValue: string | null): void {
      if (oldValue === newValue) return;
      delete this._propValues[toCamelCase(_name)];
      if (this.reactRoot) this.renderComponent();
    }

    disconnectedCallback(): void {
      this.domObserver?.disconnect();
      this.docObserver?.disconnect();
      setTimeout(() => {
        if (!this.isConnected && this.reactRoot) {
          this.reactRoot.unmount();
          this.reactRoot = null;
        }
      }, 0);
    }

    private syncNativeStyleObject(): void {
      this._parsedStyle = parseStyleDeclaration(this.style);
    }

    private syncNativeClass(): void {
      const hostClass = this.getAttribute('class') || '';
      const isHostDark = this.classList.contains(darkClass) || this.classList.contains('theme-dark');
      this._isDark = syncDarkMode ? isHostDark || isDocumentDark() : isHostDark;

      if (darkAttribute) {
        if (this._isDark) {
          if (this.getAttribute(darkAttribute) !== 'true') this.setAttribute(darkAttribute, 'true');
        } else if (this.hasAttribute(darkAttribute)) {
          this.removeAttribute(darkAttribute);
        }
      }

      const tokens = hostClass.split(/\s+/).filter(Boolean);
      if (this._isDark && !tokens.includes(darkClass)) tokens.push(darkClass);
      this._className = tokens.join(' ');
    }

    private observeMutations(): void {
      this.domObserver = new MutationObserver((mutations) => {
        let shouldRender = false;
        mutations.forEach((mutation) => {
          if (mutation.attributeName === 'style') {
            this.syncNativeStyleObject();
            shouldRender = true;
          }
          if (mutation.attributeName === 'class') {
            this.syncNativeClass();
            shouldRender = true;
          }
        });
        if (shouldRender && this.reactRoot) this.renderComponent();
      });
      this.domObserver.observe(this, { attributes: true, attributeFilter: ['style', 'class'] });

      if (syncDarkMode && typeof document !== 'undefined') {
        this.docObserver = new MutationObserver(() => {
          const prevDark = this._isDark;
          this.syncNativeClass();
          if (prevDark !== this._isDark && this.reactRoot) {
            this.renderComponent();
          }
        });
        this.docObserver.observe(document.documentElement, {
          attributes: true,
          attributeFilter: ['class', 'data-theme'],
        });
      }
    }

    private applyStyles(): void {
      if (this.stylesApplied) return;
      const stylesArray = normalizeStylesOption(options);
      if (stylesArray.length === 0) return;

      injectStylesIntoShadowRoot(this.root, stylesArray, {
        onUrlPending: (promise) => {
          this.pendingStylesheetsCount++;
          (promise as any).status = 'pending';
          this.stylePromises.push(promise);
        },
        onUrlResolved: (_link, promise) => {
          if (promise) {
            (promise as any).status = 'resolved';
          }
          this.pendingStylesheetsCount = Math.max(0, this.pendingStylesheetsCount - 1);
          if (this.reactRoot) this.renderComponent();
        },
      });
      this.stylesApplied = true;
    }

    private renderComponent(): void {
      if (!this.reactRoot) return;

      initializeLazyComponentPayload(ResolvedComponent);

      const props = extractAttributesToProps(options.attributes || [], (attrName, key) =>
        this.getPropValue(attrName, key)
      );

      const combinedProps = {
        ...props,
        style: this._parsedStyle,
        className: this._className,
        ...this._callbacks,
      };

      this.reactRoot.render(
        <Suspense fallback={<StateNotifier host={this} loading={true} fallback={options.fallback ?? null} />}>
          <StylesheetSuspense promises={this.stylePromises} />
          <StateNotifier host={this} loading={false} />
          <div
            data-shadow-portal-container="true"
            className={this._isDark ? darkClass : undefined}
            style={{ display: 'contents' }}
          >
            <ResolvedComponent {...combinedProps} />
          </div>
        </Suspense>
      );
    }
  }

  customElements.define(tagName, ReactWebComponent);
}

export default reactToWebComponent;
