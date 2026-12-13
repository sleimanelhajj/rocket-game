import { defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';

export default defineConfig({
  plugins: [preact()],
  resolve: {
    alias: { '@': '/src' },
  },
  build: {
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
