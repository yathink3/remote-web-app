import type {
  ExposedRemoteEntry,
  MountFn,
  RemoteElementOptions,
  RemoteExposeDefinition,
  RemoteRegistry,
  RemoteRegistryConfig,
} from '../types';
import { normalizeStylesOption, resolveRelativeAssetUrl } from '../utils/shadowDomUtils';
import { defineRemoteElement } from './defineRemoteElement';

function isExposeDefinition(entry: MountFn | RemoteExposeDefinition): entry is RemoteExposeDefinition {
  return Boolean(entry && typeof entry === 'object' && typeof entry.mount === 'function');
}

/**
 * Creates a framework-agnostic Module-Federation-style remote registry
 * that exposes custom elements with shared stylesheet resolution.
 */
export function createRemoteRegistry(config: RemoteRegistryConfig): RemoteRegistry {
  const { name, sharedCssFile, baseUrl, exposes } = config;
  const sharedCssUrl = sharedCssFile ? resolveRelativeAssetUrl(sharedCssFile, baseUrl) : undefined;
  const defaultStyles: string[] = [
    ...(config.styles || []),
    ...(sharedCssUrl ? [sharedCssUrl] : []),
  ];

  const entries: Array<{ tagName: string; mount: MountFn; options: RemoteElementOptions }> =
    Object.entries(exposes).map(([tagName, rawDef]) => {
      if (isExposeDefinition(rawDef)) {
        const { mount, ...entryOptions } = rawDef;
        const entryStyles = normalizeStylesOption(entryOptions);
        const mergedStyles = [...defaultStyles, ...entryStyles];
        return {
          tagName,
          mount,
          options: {
            ...entryOptions,
            ...(mergedStyles.length > 0 ? { styles: mergedStyles } : {}),
          },
        };
      }

      return {
        tagName,
        mount: rawDef,
        options: defaultStyles.length > 0 ? { styles: [...defaultStyles] } : {},
      };
    });

  return {
    name,
    sharedCssUrl,
    register() {
      entries.forEach(({ tagName, mount, options }) => {
        defineRemoteElement(tagName, mount, options);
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
