import type {
  ComponentSource,
  ExposedRemoteEntry,
  RemoteExposeDefinition,
  RemoteRegistry,
  RemoteRegistryConfig,
  WebComponentOptions,
} from '../types';
import { normalizeStylesOption, resolveRelativeAssetUrl } from '../utils/shadowDomUtils';
import { reactToWebComponent } from './reactToWebComponent';

function isExposeDefinition(
  entry: ComponentSource | RemoteExposeDefinition
): entry is RemoteExposeDefinition {
  return Boolean(entry && typeof entry === 'object' && 'component' in entry);
}

/**
 * Creates a Module-Federation-style remote registry that exposes React components
 * as Shadow DOM custom elements with shared stylesheet resolution.
 *
 * @example
 * ```ts
 * import { lazy } from 'react';
 * import { createRemoteRegistry } from 'remote-web-app/remote';
 *
 * const remote = createRemoteRegistry({
 *   name: 'jeni',
 *   sharedCssFile: 'bhishma-shared-agent-styles.min.css',
 *   baseUrl: import.meta.url,
 *   exposes: {
 *     'bhishma-chat-agent': {
 *       component: lazy(() => import('./main-components/bhishma-agent-bubble')),
 *       attributes: ['client-token', 'chat-inputs', 'user', 'agent-name'],
 *       callbacks: ['onTaskJobsNotified'],
 *     },
 *   },
 * });
 *
 * remote.register();
 * ```
 */
export function createRemoteRegistry(config: RemoteRegistryConfig): RemoteRegistry {
  const { name, sharedCssFile, baseUrl, exposes } = config;
  const sharedCssUrl = sharedCssFile ? resolveRelativeAssetUrl(sharedCssFile, baseUrl) : undefined;
  const defaultStyles: string[] = [
    ...(config.styles || []),
    ...(sharedCssUrl ? [sharedCssUrl] : []),
  ];

  const entries: Array<{ tagName: string; component: ComponentSource; options: WebComponentOptions }> =
    Object.entries(exposes).map(([tagName, rawDef]) => {
      if (isExposeDefinition(rawDef)) {
        const { component, ...entryOptions } = rawDef;
        const entryStyles = normalizeStylesOption(entryOptions);
        const mergedStyles = [...defaultStyles, ...entryStyles];
        return {
          tagName,
          component,
          options: {
            ...entryOptions,
            ...(mergedStyles.length > 0 ? { styles: mergedStyles } : {}),
          },
        };
      }

      return {
        tagName,
        component: rawDef,
        options: defaultStyles.length > 0 ? { styles: [...defaultStyles] } : {},
      };
    });

  return {
    name,
    sharedCssUrl,
    register() {
      entries.forEach(({ tagName, component, options }) => {
        reactToWebComponent(tagName, component, options);
      });
    },
    getExposes(): ExposedRemoteEntry[] {
      return entries.map(({ tagName, options }) => ({ tagName, options }));
    },
    getTags(): string[] {
      return entries.map((e) => e.tagName);
    },
  };
}

export default createRemoteRegistry;
