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

const AUTO_SHARED_CSS_TOKEN = '__REMOTE_WEB_APP_SHARED_CSS__';
// Regex intentionally uses [_] so it neither contains the literal token (skipped by generateBundle)
// nor gets constant-folded by Rollup/Rolldown/Oxc/esbuild minifiers.
const UNRESOLVED_SHARED_CSS_PATTERN = /^__REMOTE_WEB_APP_SHARED[_]CSS__$/;

function getAutoDetectedSharedCss(): string | undefined {
  const value: string = AUTO_SHARED_CSS_TOKEN;
  return value && !UNRESOLVED_SHARED_CSS_PATTERN.test(value) ? value : undefined;
}

function isExposeDefinition(entry: MountFn | RemoteExposeDefinition): entry is RemoteExposeDefinition {
  return Boolean(entry && typeof entry === 'object' && typeof entry.mount === 'function');
}

/**
 * Creates a framework-agnostic Module-Federation-style remote registry
 * that exposes custom elements with shared stylesheet resolution.
 */
export function createRemoteRegistry(config: RemoteRegistryConfig): RemoteRegistry {
  const { name, baseUrl, exposes } = config;
  const sharedCssFile = config.sharedCssFile ?? getAutoDetectedSharedCss();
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
