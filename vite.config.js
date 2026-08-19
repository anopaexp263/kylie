import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

/**
 * Base path for GitHub Pages project sites, e.g. https://<user>.github.io/kylie/
 * Override at build time with:  BASE_PATH=/some/path/ npm run build
 */
const basePath = (process.env.BASE_PATH || '/kylie/').replace(/\/?$/, '/')

// Workbox needs an absolute path for the SPA fallback within the service-worker scope.
const navigateFallback = new URL('index.html', `https://kylie.local${basePath}`).pathname

export default defineConfig({
  base: basePath,
  preview: {
    // Allow access from any host (the default only permits "localhost").
    // Safe because `npm run preview` is a local dev-only convenience command;
    // production is served from GitHub Pages.
    host: '0.0.0.0',
    allowedHosts: true
  },
  server: {
    host: '0.0.0.0',
    allowedHosts: true
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icons/*.png', 'robots.txt'],
      manifest: {
        name: 'Kylie — your AI friend',
        short_name: 'Kylie',
        description:
          'Kylie is a private AI voice companion that runs entirely on your device. No accounts, no cloud, no tracking.',
        lang: 'en',
        display: 'standalone',
        orientation: 'portrait',
        start_url: './',
        scope: './',
        background_color: '#04060c',
        theme_color: '#04060c',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icons/icon-512-maskable.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable'
          }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest}'],
        navigateFallback,
        // @mlc-ai/web-llm is split into its own chunk (lazy-imported) that
        // is several MB even minified. Raise the precache ceiling so the
        // offline shell still works on first install.
        maximumFileSizeToCacheInBytes: 12 * 1024 * 1024,
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true
      },
      devOptions: { enabled: false }
    })
  ],
  build: {
    target: 'es2020',
    sourcemap: false,
    // @mlc-ai/web-llm is a large runtime; silence the default 500 kB warning noise.
    chunkSizeWarningLimit: 4000
  }
})
