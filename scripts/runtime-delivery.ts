import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import type { Plugin } from 'vite';
import type { AssetManifest } from '../src/core/runtime-assets';

const preload = [
  'terrain/island-01-contact.gzbin',
  'models/wx17-start.glb.pack',
  'models/launcher-01.glb.pack',
];
const models = [
  'wx17-start',
  'launcher-01',
  'range-apron',
  'vegetation-preview',
  'vegetation-02',
  'civilian-01',
  'course-01',
];

// A file's digest precedes its directory so existing capture tools can identify streamed layers by name.
export function runtimeDelivery(): Plugin {
  const manifest: AssetManifest = {};
  const files = new Map<string, Buffer>();
  let base = '/';
  return {
    name: 'runtime-delivery',
    config(config, env) {
      if (env.isPreview || env.mode === 'test') return;
      const production = env.command === 'build';
      const root = resolve(config.root ?? '.');
      function emit(name: string, path: string) {
        if (!production) return path.replace(/^(public\/)?assets\//, '');
        const bytes = readFileSync(resolve(root, path));
        const source = name.endsWith('.pack') ? gzipSync(bytes, { level: 9 }) : bytes;
        const hash = createHash('sha256').update(source).digest('hex').slice(0, 16);
        const url = hash + '/' + name;
        files.set('assets/' + url, source);
        return url;
      }
      function add(name: string) {
        const path =
          (name.startsWith('models/') && name !== 'models/wx17-start.glb'
            ? 'assets/runtime/'
            : 'public/assets/') + name;
        const entry: AssetManifest[string] = { original: emit(name, path) };
        for (const variant of ['high', 'medium'] as const) {
          const derivative = 'assets/runtime/' + variant + '/' + name;
          if (existsSync(resolve(root, derivative))) entry[variant] = emit(name, derivative);
        }
        manifest[name] = entry;
        if (production && /\.(glb|u16|u8)$/.test(name)) {
          manifest[name + '.pack'] = { original: emit(name + '.pack', path) };
        }
      }
      for (const name of models) add('models/' + name + '.glb');
      add('textures/impact/plumes.webp');
      for (const dir of [
        'terrain',
        'textures/terrain/highlands',
        'textures/woodland',
        'textures/apron',
        'textures/rural',
        'textures/wx17',
      ]) {
        for (const name of readdirSync(resolve(root, 'public/assets/', dir))) add(dir + '/' + name);
      }
      return { define: { __RUNTIME_ASSETS__: JSON.stringify(manifest) } };
    },
    configResolved(config) {
      base = config.base;
    },
    buildStart() {
      for (const [fileName, source] of files) this.emitFile({ type: 'asset', fileName, source });
    },
    transformIndexHtml() {
      if (!files.size) return;
      return preload.map((key) => ({
        tag: 'link',
        attrs: {
          rel: 'preload',
          as: 'fetch',
          crossorigin: 'anonymous',
          fetchpriority: 'high',
          href: base + 'assets/' + manifest[key]!.original,
        },
        injectTo: 'head' as const,
      }));
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url?.startsWith(base + 'assets/'))
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        next();
      });
    },
  };
}
