import { forwardRef, type ForwardRefExoticComponent, type RefAttributes } from 'react';
import type { CreateWebComponentOptions } from '../types';
import { WebComponentWrapper } from './WebComponentWrapper';

/**
 * Factory function creating a ready-to-use React component bound to a remote custom element tag.
 *
 * @example
 * ```tsx
 * import { createWebComponent } from 'remote-web-app/host';
 *
 * export const JeniChatAgent = createWebComponent(
 *   'bhishma-chat-agent',
 *   'https://xjeni.netlify.app/cdn/bhishma-web-agent.es.js',
 *   {
 *     loadingOverlay: true,
 *     className: 'theme-swacch',
 *     defaultProps: { agentName: 'Jeni' },
 *   }
 * );
 * ```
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

export default createWebComponent;
