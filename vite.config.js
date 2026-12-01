import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { localWallapopStore } from './scripts/local-wallapop-store.mjs';
import { SITE } from './src/data/site.js';

// Dev server runs on :3000 (matches the screenshot workflow, screenshot.mjs).
// `/api` and `/uploads` are proxied to the VPS backend.
// Production builds use vite.config.vps.js (see DEPLOY.md).
export default defineConfig({
  plugins: [react(), localWallapopStore()],
  server: {
    port: parseInt(process.env.PORT) || 3000,
    host: true,
    proxy: {
      '/api': { target: SITE, changeOrigin: true },
      '/uploads': { target: SITE, changeOrigin: true },
    },
  },
});
