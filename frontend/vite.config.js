import { defineConfig } from 'vite';

const backend = 'http://localhost:3005';

export default defineConfig({
  build: { outDir: '../dist', emptyOutDir: true },
  server: { proxy: { '/tasks': backend, '/auth': backend } },
});
