import type { MountContext, MountedInstance, MountFn, RemoteElementOptions } from '../types';
import {
  toCamelCase,
  parseAttributeValue,
  parseStyleDeclaration,
  normalizeStylesOption,
  injectStylesIntoShadowRoot,
  getObservedAttributes,
  extractAttributesToProps,
  isDocumentDark,
} from '../utils/shadowDomUtils';

/**
 * Defines a framework-agnostic custom element (with optional Shadow DOM encapsulation)
 * backed by any mount function — Vanilla JS, Vue, Svelte, Solid, Angular, Preact, or React.
 */
export function defineRemoteElement(
  tagName: string,
  mountFn: MountFn,
  options: RemoteElementOptions = {}
): void {
  if (typeof window === 'undefined' || typeof customElements === 'undefined') {
    return;
  }
  if (customElements.get(tagName)) {
    return;
  }

  const shadowMode = options.shadowMode === undefined ? 'open' : options.shadowMode;
  const darkClass = options.darkClass ?? 'dark';
  const darkAttribute = options.darkAttribute ?? 'data-dark';
  const syncDarkMode = options.syncDarkMode !== false;
  const parseAttr = options.parseAttribute
    ? (value: string | null, attrName: string) => options.parseAttribute!(value, attrName)
    : (value: string | null) => parseAttributeValue(value);

  class RemoteCustomElement extends HTMLElement {
    private container: ShadowRoot | HTMLElement;
    private instance: MountedInstance | null = null;
    private stylesApplied = false;
    private stylePromises: Promise<void>[] = [];
    private pendingStylesheetsCount = 0;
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
      this.container = shadowMode === false ? this : this.attachShadow({ mode: shadowMode });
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
            if (this.instance) this.updateInstance();
          },
          configurable: true,
          enumerable: true,
        });
      });
    }

    private getPropValue(attrName: string, key: string): any {
      if (key in this._propValues) return this._propValues[key];
      return parseAttr(this.getAttribute(attrName), attrName);
    }

    private initializeAttributeProperties(): void {
      (options.attributes || []).forEach((attrName) => {
        if (attrName === 'style' || attrName === 'class') return;
        const key = toCamelCase(attrName);
        Object.defineProperty(this, key, {
          get: () => this.getPropValue(attrName, key),
          set: (newValue: any) => {
            this._propValues[key] = newValue;
            if (this.instance) this.updateInstance();
          },
          configurable: true,
          enumerable: true,
        });
      });
    }

    static get observedAttributes(): string[] {
      return getObservedAttributes(options.attributes);
    }

    private buildContext(): MountContext {
      const attrProps = extractAttributesToProps(options.attributes || [], (attrName, key) =>
        this.getPropValue(attrName, key)
      );
      return {
        container: this.container,
        host: this,
        props: {
          ...attrProps,
          ...this._callbacks,
        },
        style: this._parsedStyle,
        className: this._className,
        isDark: this._isDark,
        stylePromises: this.stylePromises,
        setLoading: (isLoading: boolean) => this.setLoadingState(isLoading),
      };
    }

    private updateInstance(): void {
      if (!this.instance) return;
      this.instance.update?.(this.buildContext());
    }

    connectedCallback(): void {
      this.applyStyles();
      this.syncNativeStyleObject();
      this.syncNativeClass();
      this.observeMutations();

      if (this.pendingStylesheetsCount > 0) {
        this.setLoadingState(true);
      }

      if (!this.instance) {
        const result = mountFn(this.buildContext());
        if (typeof result === 'function') {
          this.instance = { unmount: result };
        } else if (result && typeof result === 'object') {
          this.instance = result;
        } else {
          this.instance = {};
        }
      } else {
        this.updateInstance();
      }
    }

    attributeChangedCallback(name: string, oldValue: string | null, newValue: string | null): void {
      if (oldValue === newValue) return;
      delete this._propValues[toCamelCase(name)];
      if (this.instance) this.updateInstance();
    }

    disconnectedCallback(): void {
      this.domObserver?.disconnect();
      this.docObserver?.disconnect();
      setTimeout(() => {
        if (!this.isConnected && this.instance) {
          this.instance.unmount?.();
          this.instance = null;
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
        let shouldUpdate = false;
        mutations.forEach((mutation) => {
          if (mutation.attributeName === 'style') {
            this.syncNativeStyleObject();
            shouldUpdate = true;
          }
          if (mutation.attributeName === 'class') {
            this.syncNativeClass();
            shouldUpdate = true;
          }
        });
        if (shouldUpdate && this.instance) this.updateInstance();
      });
      this.domObserver.observe(this, { attributes: true, attributeFilter: ['style', 'class'] });

      if (syncDarkMode && typeof document !== 'undefined') {
        this.docObserver = new MutationObserver(() => {
          const prevDark = this._isDark;
          this.syncNativeClass();
          if (prevDark !== this._isDark && this.instance) {
            this.updateInstance();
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

      injectStylesIntoShadowRoot(this.container, stylesArray, {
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
          if (this.instance) this.updateInstance();
        },
      });
      this.stylesApplied = true;
    }
  }

  customElements.define(tagName, RemoteCustomElement);
}

export default defineRemoteElement;
