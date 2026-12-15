import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';

export default defineConfig({
  plugins: [
    preact(),
    {
      name: 'pack-island-assets',
      apply: 'build',
      buildStart() {
        for (const file of [
          'terrain/island-01.u16',
          'terrain/island-01.masks.u8',
          'models/wx17-start.glb',
          'models/launcher-01.glb',
          'models/vegetation-01.glb',
          'models/vegetation-02.glb',
          'models/vegetation-preview.glb',
          'models/course-01.glb',
          'models/civilian-01.glb',
        ]) {
          const source = gzipSync(readFileSync('public/assets/' + file), { level: 9 });
          this.emitFile({ type: 'asset', fileName: 'assets/' + file + '.pack', source });
        }
      },
    },
  ],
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
