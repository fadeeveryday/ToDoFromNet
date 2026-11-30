import { defineConfig } from 'vite';

export default defineConfig({
  build: { outDir: '../dist', emptyOutDir: true },
  server: { proxy: { '/tasks': 'http://localhost:3005' } },
});
