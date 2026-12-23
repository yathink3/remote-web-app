import type { LibraryOptions, Plugin, UserConfig } from 'vite';

export const AUTO_SHARED_CSS_TOKEN = '__REMOTE_WEB_APP_SHARED_CSS__';

export interface RemoteWebAppPluginOptions {
  /**
   * Global variable name for `build.lib.name` (required by Vite when emitting `umd` or `iife`).
   * Auto-derived as camelCase from `fileName` when a string is given, otherwise `'RemoteWebApp'`.
   */
  name?: string;
  /**
   * Output module formats for `build.lib.formats` (e.g. `['es', 'iife']`).
   * @default ['es']
   */
  outputFormats?: LibraryOptions['formats'];
  /**
   * Entry file for `build.lib.entry`.
   * @default 'src/web-components/index.ts'
   */
  entry?: LibraryOptions['entry'];
  /**
   * Output directory for `build.outDir`.
   * @default 'dist/cdn'
   */
  outDir?: string;
  /**
   * Whether to empty `outDir` before building (`build.emptyOutDir`).
   * @default false
   */
  emptyOutDir?: boolean;
  /**
   * Base file name or custom generator for `build.lib.fileName`.
   * When a string (e.g. `'my-remote'`) is provided, emits
   * `<name>.es.js` and `<name>.min.js` (for `iife`).
   * When a function is provided, it is forwarded directly to `build.lib.fileName`.
   */
  fileName?: string | ((format: string, entryName: string) => string);
  /**
   * Optional CSS file name (with or without `.css`) passed to `build.lib.cssFileName`.
   * When omitted, Vite's emitted CSS file name (or existing `build.lib.cssFileName`) is auto-detected.
   */
  cssFileName?: string;
  /**
   * Optional filter used when multiple `.css` assets are emitted in a single build.
   */
  match?: RegExp | ((fileName: string) => boolean);
  /**
   * Optional custom placeholder token to replace in JS chunks.
   * @default '__REMOTE_WEB_APP_SHARED_CSS__'
   */
  replaceToken?: string;
}

const DEFAULT_OUT_DIR = 'dist/cdn';
const DEFAULT_EMPTY_OUT_DIR = false;
const DEFAULT_ENTRY = 'src/web-components/index.ts';
const DEFAULT_OUTPUT_FORMATS: LibraryOptions['formats'] = ['es'];

function defaultFileName(baseName: string) {
  return (format: string) => `${baseName}.${format === 'iife' ? 'min' : format}.js`;
}

function toLibName(input: string): string {
  const camel = input
    .replace(/[^a-zA-Z0-9_$]+([a-zA-Z0-9_$]?)/g, (_, ch: string) => (ch ? ch.toUpperCase() : ''))
    .replace(/^[^a-zA-Z_$]+/, '');
  return camel || 'RemoteWebApp';
}

interface BundleAsset {
  type: 'asset';
  fileName: string;
  source?: string | Uint8Array;
}

interface BundleChunk {
  type: 'chunk';
  fileName: string;
  code: string;
}

type BundleItem = BundleAsset | BundleChunk | { type: string; fileName: string };

function stripCssExt(name: string): string {
  return name.replace(/\.css$/i, '');
}

function getAssetByteLength(asset: BundleAsset): number {
  const { source } = asset;
  if (typeof source === 'string') return source.length;
  if (source && typeof source.byteLength === 'number') return source.byteLength;
  return 0;
}

function pickCssAsset(
  cssAssets: BundleAsset[],
  options: RemoteWebAppPluginOptions,
  preferredBaseName?: string
): string | undefined {
  if (cssAssets.length === 0) return undefined;

  if (options.match) {
    const matcher = options.match;
    const matched = cssAssets.find((asset) =>
      typeof matcher === 'function' ? matcher(asset.fileName) : matcher.test(asset.fileName)
    );
    if (matched) return matched.fileName;
  }

  if (preferredBaseName) {
    const expected = `${stripCssExt(preferredBaseName)}.css`;
    const exact = cssAssets.find(
      (asset) => asset.fileName === expected || asset.fileName.endsWith(`/${expected}`)
    );
    if (exact) return exact.fileName;
  }

  if (cssAssets.length === 1) {
    return cssAssets[0].fileName;
  }

  // When multiple CSS files exist with no explicit filter, pick the largest shared stylesheet.
  const sorted = [...cssAssets].sort((a, b) => getAssetByteLength(b) - getAssetByteLength(a));
  return sorted[0].fileName;
}

/**
 * Vite plugin that auto-detects the emitted shared CSS asset in library/CDN builds
 * and injects its file name directly into `createRemoteRegistry` — eliminating the need
 * to manually duplicate `cssFileName` and `define.__common_shared_css__`.
 *
 * Compatible with Rollup (Vite 4–7) and Rolldown (Vite 8), including multi-format builds (`es` + `iife`).
 */
export function remoteWebAppPlugin(options: RemoteWebAppPluginOptions = {}): Plugin {
  const token = options.replaceToken ?? AUTO_SHARED_CSS_TOKEN;
  let configuredCssBaseName: string | undefined;
  let lastDetectedCss: string | undefined;

  return {
    name: 'remote-web-app:auto-css',
    apply: 'build',
    enforce: 'post',

    config(userConfig: UserConfig) {
      const existingBuild = userConfig.build;
      const existingLib =
        existingBuild?.lib && typeof existingBuild.lib === 'object'
          ? existingBuild.lib
          : undefined;

      const resolvedOutDir = options.outDir ?? existingBuild?.outDir ?? DEFAULT_OUT_DIR;
      const resolvedEmptyOutDir =
        options.emptyOutDir ?? existingBuild?.emptyOutDir ?? DEFAULT_EMPTY_OUT_DIR;
      const resolvedEntry = options.entry ?? existingLib?.entry ?? DEFAULT_ENTRY;

      let resolvedFileName = existingLib?.fileName;
      if (typeof options.fileName === 'function') {
        resolvedFileName = options.fileName;
      } else if (typeof options.fileName === 'string') {
        resolvedFileName = defaultFileName(options.fileName);
      } else if (!resolvedFileName) {
        resolvedFileName = defaultFileName('remote-web-app');
      }

      const resolvedName =
        options.name ??
        existingLib?.name ??
        (typeof options.fileName === 'string' ? toLibName(options.fileName) : 'RemoteWebApp');

      const resolvedFormats =
        options.outputFormats ?? existingLib?.formats ?? DEFAULT_OUTPUT_FORMATS;

      const libConfig: LibraryOptions = {
        ...existingLib,
        name: resolvedName,
        entry: resolvedEntry,
        formats: resolvedFormats,
        fileName: resolvedFileName,
      };

      if (options.cssFileName) {
        configuredCssBaseName = stripCssExt(options.cssFileName);
        libConfig.cssFileName = configuredCssBaseName;
      } else if (existingLib?.cssFileName) {
        configuredCssBaseName = stripCssExt(existingLib.cssFileName);
      }

      return {
        build: {
          outDir: resolvedOutDir,
          emptyOutDir: resolvedEmptyOutDir,
          lib: libConfig,
        },
      };
    },

    buildStart() {
      lastDetectedCss = undefined;
    },

    generateBundle: {
      order: 'post',
      handler(_outputOptions, bundle) {
        const items = Object.values(bundle) as BundleItem[];
        const cssAssets = items.filter(
          (item): item is BundleAsset => item.type === 'asset' && item.fileName.endsWith('.css')
        );

        const detectedCss =
          pickCssAsset(cssAssets, options, configuredCssBaseName) ?? lastDetectedCss;

        if (!detectedCss) {
          return;
        }

        lastDetectedCss = detectedCss;

        for (const item of items) {
          if (item.type !== 'chunk') continue;
          const chunk = item as BundleChunk;
          if (typeof chunk.code === 'string' && chunk.code.includes(token)) {
            chunk.code = chunk.code.split(token).join(detectedCss);
          }
        }
      },
    },
  };
}

export default remoteWebAppPlugin;
