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
  sharedCssFile: 'bhishma-shared-agent-styles.min.css',
  baseUrl: import.meta.url,
  exposes: {
    'bhishma-chat-agent': {
      attributes: ['client-token', 'chat-inputs', 'user', 'agent-name'],
      callbacks: ['onTaskJobsNotified'],
      mount: createReactAdapter(lazy(() => import('./main-components/bhishma-agent-bubble'))),
    },
  },
});

remote.register();
```

---

## Host App (Consume Remotes)

### Framework-Agnostic (Vanilla JS / Any Framework)

```ts
import { createHostRegistry } from 'remote-web-app/host';

const host = createHostRegistry({
  url: 'https://cdn.example.com/bhishma-web-agent.es.js',
  className: 'theme-swacch',
});

const handle = host.mount(document.getElementById('app')!, 'bhishma-chat-agent', {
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

export const JeniChatAgent = host.createComponent('bhishma-chat-agent', {
  loadingOverlay: true,
  defaultProps: { agentName: 'Jeni' },
});

// Or render the bound wrapper directly (no `remoteUrl` needed; registry defaults apply):
<host.WebComponentWrapper tag="bhishma-chat-agent" loadingOverlay agentName="Jeni" />

// Or use the bound hook directly inside any component (URL validation is built in):
const { status: mfStatus, error } = host.useRemote();
// const { status: mfStatus, error } = host.useRemote(isEnabled);
```

---

## License

MIT © [Yathin](https://github.com/yathink3)
