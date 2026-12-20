import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

const base = process.env.VITE_BASE_PATH || '/';
const isDevEnv = process.env.VITE_APP_ENV === 'dev';

export default defineConfig({
  base,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: [
        'favicon.svg',
        'icons/icon-192.svg',
        'icons/icon-512.svg',
        'icons/icon-192.png',
        'icons/icon-512.png',
        'icons/icon-maskable-512.png',
        'icons/apple-touch-icon.png',
      ],
      manifest: {
        id: base,
        scope: base,
        dir: 'ltr',
        name: isDevEnv
          ? 'Rassembler pour Régner (DEV / TEST)'
          : 'Rassembler pour Régner — Simulation Politique 2027',
        short_name: isDevEnv ? 'Rassembler DEV' : 'Rassembler',
        description:
          'Jeu de stratégie et de simulation politique française : campagne présidentielle 2027 et quinquennat 2027–2032.',
        categories: ['games', 'strategy', 'simulation'],
        theme_color: '#090D16',
        background_color: '#090D16',
        display: 'standalone',
        orientation: 'any',
        lang: 'fr',
        start_url: base,
        icons: [
          {
            src: `${base}icons/icon-192.png`,
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: `${base}icons/icon-512.png`,
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: `${base}icons/icon-maskable-512.png`,
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,json,woff2}'],
        navigateFallback: `${base}index.html`,
        ignoreURLParametersMatching: [/^seed$/, /^utm_/, /^fbclid$/],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
      },
    }),
  ],
  build: {
    target: 'es2022',
    sourcemap: false,
  },
});
