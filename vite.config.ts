import { defineConfig } from 'vite';
import { resolve } from 'path';

export default defineConfig({
  build: {
    target: 'es2022',
    lib: {
      entry: {
        index: resolve(__dirname, 'src/index.ts'),
        'remote/index': resolve(__dirname, 'src/remote/index.ts'),
        'host/index': resolve(__dirname, 'src/host/index.ts'),
        'react/index': resolve(__dirname, 'src/react/index.ts'),
        'utils/shadowDomUtils': resolve(__dirname, 'src/utils/shadowDomUtils.ts'),
        'vite/index': resolve(__dirname, 'src/vite/index.ts'),
      },
      formats: ['es'],
      fileName: (_format, entryName) => `${entryName}.js`,
    },
    rollupOptions: {
      external: ['react', 'react-dom', 'react-dom/client', 'react/jsx-runtime'],
    },
    sourcemap: false,
    minify: 'esbuild',
    emptyOutDir: true,
  },
});
