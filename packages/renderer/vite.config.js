// ------------------------------
// vite.config.js
//
// Author: Starvoxel AI Agent - 2026-11-13
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Build settings for the renderer bundle. Paths are relative because the desktop app serves it over
 * its own protocol, not a web server (AD-18).
 */

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/**
 * The production build of the renderer. The desktop app serves `dist/` over its own protocol
 * (AD-18), so every asset path is relative and nothing is loaded from the network.
 */
export default defineConfig({
  base: './',
  plugins: [react()],
  // The save worker is a module like the page, so it shares the page's chunks (H1.6.5).
  worker: { format: 'es' },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2023',
    sourcemap: false,
    modulePreload: { polyfill: false },
    // The bundle loads from disk inside the app, so its size costs memory, not download time.
    chunkSizeWarningLimit: 1500,
  },
});
