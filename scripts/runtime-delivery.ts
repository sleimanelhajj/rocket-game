import { missionFilms } from '../src/config/mission-media.ts';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import type { HtmlTagDescriptor, IndexHtmlTransformContext, Plugin } from 'vite';
import type { AssetManifest } from '../src/core/runtime-assets';

/** Preserve the installed software notices alongside the minified JS. */
export function runtimeNotices(root = '.') {
  const read = (file: string) => readFileSync(resolve(root, 'node_modules', file), 'utf8').trim();
  const three = read('three/LICENSE');
  const meshopt = read('three/examples/jsm/libs/meshopt_decoder.module.js');
  const author = meshopt.match(/^\/\/ (Copyright.*)$/m)?.[1];
  if (!author) throw Error('Review meshoptimizer decoder attribution before packaging');
  return [
    'Game artwork and audio created for this project. Scanned materials from Poly Haven (CC0 1.0) https://polyhaven.com/license',
    'Runtime software notices',
    ...[
      'preact',
      '@preact/signals',
      '@preact/signals-core',
      'three',
      'fflate',
      '@dimforge/rapier3d-compat',
    ].map((name) => name + '\n' + read(name + '/LICENSE')),
    'meshoptimizer decoder\n' + three.replace(/^Copyright.*$/m, author),
    'idb-keyval\n' + read('idb-keyval/LICENCE'),
    // idb-keyval contains the short Apache notice. Supply the standard text too.
    read('@eslint/core/LICENSE'),
  ].join('\n\n');
}

const preload = [
  'terrain/island-01-contact.gzbin',
  'models/campaign-fleet.glb.pack',
  'models/launcher-01.glb.pack',
];
const models = ['campaign-fleet', 'launcher-01', 'range-apron', 'civilian-01', 'course-01', 'city', 'scout'];

/** Hint the one import required by boot(). Vite still applies CSS and handles import failures. */
export function criticalPreloads(html: string, { bundle, chunk }: IndexHtmlTransformContext, base: string) {
  const tags: HtmlTagDescriptor[] = [];
  if (!bundle || !chunk) return tags;
  // The dynamic app can import Vite helpers from the existing landing script.
  const seen = new Set([chunk.fileName]);
  function hint(file: string, style = false) {
    const href = base + file;
    if (seen.has(file)) return false;
    seen.add(file);
    if (!html.includes(`href="${href}"`) && !html.includes(`href='${href}'`)) {
      tags.push({
        tag: 'link',
        attrs: {
          href,
          crossorigin: 'anonymous',
          ...(style ? { rel: 'preload', as: 'style' } : { rel: 'modulepreload' }),
        },
        injectTo: 'head',
      });
    }
    return true;
  }
  function visit(file: string) {
    const item = bundle![file];
    if (item?.type !== 'chunk' || !hint(file)) return;
    for (const dep of item.imports) visit(dep);
    for (const css of item.viteMetadata?.importedCss ?? []) hint(css, true);
  }
  for (const file of chunk.dynamicImports) {
    const item = bundle[file];
    if (item?.type === 'chunk' && item.facadeModuleId?.endsWith('/src/game/app.ts')) visit(file);
  }
  return tags;
}

// A file's digest precedes its directory so existing capture tools can identify streamed layers by name.
export function runtimeDelivery(distribution = process.env.VITE_CRAZYGAMES): Plugin {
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
        const model = 'assets/runtime/' + name;
        const medium = 'assets/runtime/medium/' + name;
        const compact = existsSync(resolve(root, medium)) ? medium : 'assets/runtime/high/' + name;
        const path =
          production && existsSync(resolve(root, compact))
            ? compact
            : name.startsWith('models/') && existsSync(resolve(root, model))
              ? model
              : 'public/assets/' + name;
        const key = production && /\.(glb|u16|u8)$/.test(name) ? name + '.pack' : name;
        manifest[key] = { original: emit(key, path) };
        if (!production && !name.startsWith('textures/terrain/highlands/')) {
          for (const variant of ['high', 'medium'] as const) {
            const derivative = 'assets/runtime/' + variant + '/' + name;
            if (existsSync(resolve(root, derivative))) manifest[key]![variant] = emit(name, derivative);
          }
        }
      }
      for (const name of [
        ...models.filter((name) => name !== 'scout' || (distribution !== 'basic' && distribution !== 'full')),
        'desert-fleet',
        'desert-stealth',
        'drone-runway',
        ...(production ? ['vegetation-01'] : ['vegetation-preview', 'vegetation-02']),
      ])
        add('models/' + name + '.glb');
      if (existsSync(resolve(root, 'public/assets/intro.webm'))) add('intro.webm');
      for (const clip of ['column-order', 'base-fallen']) add('audio/' + clip + '.mp3');
      for (const name of missionFilms) add('intel/' + name + '.webm');
      add('textures/impact/plumes.webp');
      for (const dir of [
        'terrain',
        'textures/terrain/highlands',
        'textures/woodland',
        'textures/apron',
        'textures/rural',
      ]) {
        for (const name of readdirSync(resolve(root, 'public/assets/', dir))) add(dir + '/' + name);
      }
      return { define: { __RUNTIME_ASSETS__: JSON.stringify(manifest) } };
    },
    configResolved(config) {
      base = config.base;
    },
    buildStart() {
      if (files.size) this.emitFile({ type: 'asset', fileName: 'NOTICE.txt', source: runtimeNotices() });
      for (const [fileName, source] of files) this.emitFile({ type: 'asset', fileName, source });
    },
    transformIndexHtml(html, ctx) {
      if (!files.size) return;
      const assets = preload.map((key) => ({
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
      return [...criticalPreloads(html, ctx, base), ...assets];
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
