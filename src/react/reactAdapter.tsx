import { Suspense, useEffect, lazy, type ComponentType, type ReactNode } from 'react';
import ReactDOM from 'react-dom/client';
import type { MountContext, MountFn, RemoteElementOptions } from '../types';
import { defineRemoteElement } from '../remote/defineRemoteElement';

/**
 * Structural React component type that avoids React 18 vs React 19 `ReactNode` (`bigint`)
 * mismatches when consumers use a different `@types/react` version (e.g. via `npm link` or `file:`).
 */
type AnyReactComponent =
  | ((props: any) => any)
  | (new (props: any) => any)
  | { readonly $$typeof: symbol; [key: string]: any };

export type ReactComponentSource =
  | ComponentType<any>
  | AnyReactComponent
  | (
      () => Promise<
        { default: ComponentType<any> | AnyReactComponent } | ComponentType<any> | AnyReactComponent
      >
    );

export interface ReactAdapterOptions {
  /** Fallback UI rendered while lazy components or shadow stylesheets load. */
  fallback?: ReactNode;
  /** Class applied to the internal Shadow DOM portal container when dark mode is active. @default 'dark' */
  darkClass?: string;
}

export interface ReactWebComponentOptions extends RemoteElementOptions {
  /** Fallback UI rendered while lazy components or shadow stylesheets load. */
  fallback?: ReactNode;
}

function resolveReactComponent(input: ReactComponentSource): ComponentType<any> {
  if (input && typeof input === 'object' && (input as any).$$typeof === Symbol.for('react.lazy')) {
    return input as unknown as ComponentType<any>;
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
}

function initializeLazyPayload(resolvedComponent: any): void {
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
}

const StylesheetSuspense = ({ promises }: { promises: Promise<void>[] }): null => {
  for (const promise of promises) {
    if ((promise as any).status === 'pending') throw promise;
  }
  return null;
};

const StateNotifier = ({
  setLoading,
  loading,
  fallback,
}: {
  setLoading: (val: boolean) => void;
  loading: boolean;
  fallback?: ReactNode;
}) => {
  useEffect(() => {
    setLoading(loading);
  }, [setLoading, loading]);
  return <>{fallback ?? null}</>;
};

/**
 * Creates a framework-agnostic `MountFn` adapter for any React 18/19 component
 * (or `React.lazy` / dynamic `() => import(...)` loader).
 */
export function createReactAdapter(
  componentOrLoader: ReactComponentSource,
  options: ReactAdapterOptions = {}
): MountFn {
  const ResolvedComponent = resolveReactComponent(componentOrLoader);
  const darkClass = options.darkClass ?? 'dark';

  return (initialCtx: MountContext) => {
    const root = ReactDOM.createRoot(initialCtx.container as unknown as HTMLElement);

    if (
      ResolvedComponent &&
      typeof ResolvedComponent === 'object' &&
      (ResolvedComponent as any).$$typeof === Symbol.for('react.lazy')
    ) {
      initialCtx.setLoading(true);
    }

    const render = (ctx: MountContext) => {
      initializeLazyPayload(ResolvedComponent);
      root.render(
        <Suspense
          fallback={<StateNotifier setLoading={ctx.setLoading} loading={true} fallback={options.fallback} />}
        >
          <StylesheetSuspense promises={ctx.stylePromises} />
          <StateNotifier setLoading={ctx.setLoading} loading={false} />
          <div
            data-shadow-portal-container="true"
            className={ctx.isDark ? darkClass : undefined}
            style={{ display: 'contents' }}
          >
            <ResolvedComponent {...ctx.props} style={ctx.style} className={ctx.className} />
          </div>
        </Suspense>
      );
    };

    render(initialCtx);

    return {
      update: render,
      unmount: () => root.unmount(),
    };
  };
}

/**
 * Convenience wrapper combining `defineRemoteElement` + `createReactAdapter`.
 */
export function reactToWebComponent(
  tagName: string,
  componentOrLoader: ReactComponentSource,
  options: ReactWebComponentOptions = {}
): void {
  const { fallback, ...elementOptions } = options;
  defineRemoteElement(
    tagName,
    createReactAdapter(componentOrLoader, { fallback, darkClass: elementOptions.darkClass }),
    elementOptions
  );
}
