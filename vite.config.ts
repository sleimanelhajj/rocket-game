import { defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';
import { runtimeDelivery } from './scripts/runtime-delivery.ts';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';

function careerRelease() {
  const commit = process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA;
  if (commit) return commit;
  try {
    return execFileSync('git', ['rev-parse', '--verify', 'HEAD'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    // A source archive may have no Git metadata. Bake one ID into the whole build.
    return randomUUID();
  }
}

export default defineConfig(({ command }) => ({
  define: command === 'build' ? { 'import.meta.env.CAREER_RELEASE': JSON.stringify(careerRelease()) } : {},
  base: './',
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
}));
