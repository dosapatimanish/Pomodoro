/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      // Serve manifest + service worker from `vite dev` so Chrome offers install on localhost.
      devOptions: { enabled: true, navigateFallbackAllowlist: [/^\/$/] },
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Pomodoro',
        short_name: 'Pomodoro',
        description: 'A minimal pomodoro timer. No ads, no tracking, works offline.',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#e7c6c2',
        theme_color: '#e7c6c2',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,webmanifest}'],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/privacy\.html$/],
        // Only same-origin app files are precached. No runtime caching rules, so
        // Google sign-in and Drive responses are never cached.
        runtimeCaching: [],
      },
    }),
  ],
  worker: { format: 'es' },
  build: {
    rolldownOptions: {
      output: {
        // Libraries change rarely: separate chunks stay cached across app updates.
        advancedChunks: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
            { name: 'state', test: /node_modules[\\/](@reduxjs|redux|react-redux|immer|reselect|redux-thunk)[\\/]/ },
            { name: 'gsap', test: /node_modules[\\/]gsap[\\/]/ },
          ],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['src/test/setup.ts'],
  },
})
