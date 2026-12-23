# remote-web-app

**Framework-agnostic**, Module-Federation-style **Remote & Host** mapping library powered by **Web Components**, **Shadow DOM**, and dynamic ES module imports.

Works with **Vanilla JS/TS, React, Vue, Svelte, Angular, Solid, Preact, Lit**, or any framework — across Vite, Bun, Webpack, and CRA.

## Installation

```bash
npm install remote-web-app
# or
bun add remote-web-app
```

## Subpath Exports

| Import | Framework Required | Exports |
|---|---|---|
| `remote-web-app` | None (pure DOM) | `remote`, `host`, `utils`, types |
| `remote-web-app/remote` | None (pure DOM) | `defineRemoteElement`, `createRemoteRegistry` |
| `remote-web-app/host` | None (pure DOM) | `createHostRegistry`, `mountRemote`, `loadRemote`, `getRemoteStatus`, `clearRemoteCache` |
| `remote-web-app/utils` | None (pure DOM) | Shadow DOM, style injection, attribute & URL utilities |
| `remote-web-app/react` | React 18/19 (optional) | `createReactAdapter`, `reactToWebComponent`, `createReactHostRegistry`, `createWebComponent`, `WebComponentWrapper`, `useRemote` |
| `remote-web-app/vite` | Vite (build-time only) | `remoteWebAppPlugin` (auto-detects emitted CSS asset & injects it into `createRemoteRegistry`) |

---

## Remote App (Expose Components)

### Framework-Agnostic (Vanilla JS, Vue, Svelte, etc.)

```ts
import { createRemoteRegistry } from 'remote-web-app/remote';

const remote = createRemoteRegistry({
  name: 'my-remote',
  sharedCssFile: 'styles.min.css',
  baseUrl: import.meta.url,
  exposes: {
    'my-widget': {
      attributes: ['title', 'user'],
      callbacks: ['onClose'],
      mount({ container, props }) {
        const el = document.createElement('div');
        el.textContent = props.title ?? 'Hello';
        container.appendChild(el);

        return {
          update({ props: next }) {
            el.textContent = next.title ?? 'Hello';
          },
          unmount() {
            el.remove();
          },
        };
      },
    },
  },
});

remote.register();
```

### Vue 3 Example

```ts
import { createApp } from 'vue';
import { defineRemoteElement } from 'remote-web-app/remote';
import MyWidget from './MyWidget.vue';

defineRemoteElement(
  'my-vue-widget',
  ({ container, props }) => {
    const app = createApp(MyWidget, props);
    app.mount(container);
    return { unmount: () => app.unmount() };
  },
  { attributes: ['title', 'user'] }
);
```

### React Example (`remote-web-app/react`)

```ts
import { lazy } from 'react';
import { createRemoteRegistry } from 'remote-web-app/remote';
import { createReactAdapter } from 'remote-web-app/react';

const remote = createRemoteRegistry({
  name: 'jeni',
  sharedCssFile: 'my-shared-styles.min.css',
  baseUrl: import.meta.url,
  exposes: {
    'my-chat-agent': {
      attributes: ['client-token', 'chat-inputs', 'user', 'agent-name'],
      callbacks: ['onTaskJobsNotified'],
      mount: createReactAdapter(lazy(() => import('./components/my-chat-agent'))),
    },
  },
});

remote.register();
```

### Auto-Detecting Shared CSS with Vite (`remote-web-app/vite`)

Instead of manually duplicating `build.lib.cssFileName` and `define.__common_shared_css__`, add `remoteWebAppPlugin()` to your Vite config and omit `sharedCssFile` from `createRemoteRegistry`:

```ts
// vite.config.cdn.ts
import { remoteWebAppPlugin } from 'remote-web-app/vite';

export default defineConfig({
  plugins: [
    // Defaults: outDir: 'dist/cdn', emptyOutDir: false, outputFormats: ['es'],
    // entry: 'src/web-components/index.ts', fileName: '<name>.es.js' / '<name>.min.js'
    remoteWebAppPlugin({
      fileName: 'my-remote', // optional; or pass a custom (format, entryName) => string
      outputFormats: ['es', 'iife'], // optional; defaults to ['es']
      // cssFileName: 'my-shared-styles.min', // optional; auto-detected when omitted
    }),
  ],
});
```

```ts
// src/web-components/index.ts
import './style.css';
import { createRemoteRegistry } from 'remote-web-app/remote';

const remote = createRemoteRegistry({
  name: 'my-remote',
  baseUrl: import.meta.url,
  exposes: {
    /* ... */
  },
});

remote.register();
```

`remoteWebAppPlugin` inspects the emitted `.css` asset during `generateBundle` (compatible with Rollup and Rolldown/Vite 8, including multi-format `es` + `iife` builds) and injects its file name automatically. Explicit `sharedCssFile` always takes precedence if provided.

---

## Host App (Consume Remotes)

### Framework-Agnostic (Vanilla JS / Any Framework)

```ts
import { createHostRegistry } from 'remote-web-app/host';

const host = createHostRegistry({
  url: 'https://cdn.example.com/my-remote.es.js',
  className: 'theme-swacch',
});

const handle = host.mount(document.getElementById('app')!, 'my-chat-agent', {
  props: {
    clientToken: '...',
    agentName: 'Jeni',
  },
});

// Update props dynamically
handle.update({ agentName: 'Assistant' });

// Tear down when finished
handle.unmount();
```

### React Host (`remote-web-app/react`)

```tsx
import { createReactHostRegistry } from 'remote-web-app/react';

export const host = createReactHostRegistry({
  url: process.env.BASE_JENI_URL,
  className: 'theme-swacch',
  loadingComponent: <div>Loading...</div>,
});

export const MyChatAgent = host.createComponent('my-chat-agent', {
  loadingOverlay: true,
  defaultProps: { agentName: 'Assistant' },
});

// Or render the bound wrapper directly (no `remoteUrl` needed; registry defaults apply):
<host.WebComponentWrapper tag="my-chat-agent" loadingOverlay agentName="Assistant" />

// Or use the bound hook directly inside any component (URL validation is built in):
const { status: mfStatus, error } = host.useRemote();
// const { status: mfStatus, error } = host.useRemote(isEnabled);
```

---

## License

MIT © [Yathin](https://github.com/yathink3)
