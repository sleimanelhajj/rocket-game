import { defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';
import { runtimeDelivery } from './scripts/runtime-delivery.ts';

export default defineConfig({
  plugins: [preact(), runtimeDelivery()],
  resolve: {
    alias: { '@': '/src' },
  },
  build: {
    copyPublicDir: false,
    rolldownOptions: {
      output: {
        codeSplitting: {
          // First match wins. The renderer and addons share one copy of core and TSL.
          groups: [
            { name: 'three-core', test: /[\\/]three[\\/]build[\\/]three\.(core|tsl)\.js$/ },
            { name: 'three-renderer', test: /[\\/]node_modules[\\/]three[\\/]/ },
          ],
        },
      },
    },
  },
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
