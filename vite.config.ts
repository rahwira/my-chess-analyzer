import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: null, // we register manually in main.tsx
      includeAssets: ['icons/*.png', 'icons/*.svg'],
      manifest: {
        name: 'My Chess Analyzer',
        short_name: 'Chess Analyzer',
        description: 'Play chess against Stockfish and review your games.',
        theme_color: '#1a2456',
        background_color: '#1a2456',
        display: 'standalone',
        start_url: './',
        scope: './',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,wasm,txt}'],
        maximumFileSizeToCacheInBytes: 12 * 1024 * 1024, // Stockfish wasm is ~7 MB
        navigateFallback: 'index.html',
      },
    }),
  ],
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
} as never);
