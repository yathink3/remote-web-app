# remote-web-app

Module-Federation-style **Remote & Host** mapping library powered by **Web Components**, **Shadow DOM**, and dynamic ES module imports.

Works across Vite, Bun, Webpack, and CRA without bundler-specific federation plugins.

## Installation

```bash
npm install remote-web-app
# or
bun add remote-web-app
```

## Subpath Exports

| Import | Purpose |
|---|---|
| `remote-web-app` | Full barrel export (`remote`, `host`, `utils`, types) |
| `remote-web-app/remote` | `createRemoteRegistry`, `reactToWebComponent` |
| `remote-web-app/host` | `createHostRegistry`, `createWebComponent`, `WebComponentWrapper`, `useRemote`, `loadRemote`, `getRemoteStatus`, `clearRemoteCache` |
| `remote-web-app/utils` | Shadow DOM & attribute utilities |

---

## Remote App (Expose Components)

Use `createRemoteRegistry` in your remote microfrontend entry file (e.g. CDN ES module build):

```ts
import { lazy } from 'react';
import { createRemoteRegistry } from 'remote-web-app/remote';
import './style.css';

const remote = createRemoteRegistry({
  name: 'jeni',
  sharedCssFile: 'bhishma-shared-agent-styles.min.css',
  baseUrl: import.meta.url,
  exposes: {
    'bhishma-chat-agent': {
      component: lazy(() => import('./main-components/bhishma-agent-bubble')),
      attributes: ['client-token', 'chat-inputs', 'user', 'conversation-id', 'agent-name'],
      callbacks: ['onTaskApplicationsNotified', 'onTaskJobsNotified', 'onTaskCandidatesNotified'],
    },
    'bhishma-copilet': {
      component: lazy(() => import('./main-components/bhishma-copilet')),
      attributes: ['client-token', 'chat-inputs', 'user', 'job-id', 'agent-name'],
      callbacks: ['onBack', 'onPipelineDataChange'],
    },
  },
});

remote.register();
```

Or register a single component directly:

```ts
import { reactToWebComponent } from 'remote-web-app/remote';

reactToWebComponent('my-widget', MyWidget, {
  attributes: ['user', 'config'],
  callbacks: ['onClose'],
  styles: ['https://cdn.example.com/my-widget.css'],
});
```

---

## Host App (Consume Remotes)

Use `createHostRegistry` to map remote names to ES module URLs and create React components using `"<remoteName>/<tagName>"` syntax:

```tsx
import { createHostRegistry } from 'remote-web-app/host';

export const host = createHostRegistry({
  remotes: {
    jeni: {
      url: process.env.BASE_JENI_URL,
      className: 'theme-swacch',
    },
  },
  loadingComponent: <div>Loading...</div>,
});

export const JeniChatAgent = host.createComponent('jeni/bhishma-chat-agent', {
  loadingOverlay: true,
  defaultProps: { agentName: 'Jeni' },
});
```

Then render it like any normal React component:

```tsx
<JeniChatAgent
  clientToken={user.clientToken}
  user={user}
  onTaskJobsNotified={handleJobs}
/>
```

Or use the low-level hook / loader directly:

```ts
import { useRemote, loadRemote } from 'remote-web-app/host';

const { status, error } = useRemote('https://cdn.example.com/remote.es.js');
await loadRemote('https://cdn.example.com/remote.es.js');
```

---

## License

MIT © [Yathin](https://github.com/yathink3)
