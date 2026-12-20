import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { criticalPreloads, runtimeDelivery, runtimeNotices } from '../../scripts/runtime-delivery';
import type { IndexHtmlTransformContext } from 'vite';
import type { AssetManifest } from './runtime-assets';

it('hints the startup app, shared static dependencies and styles exactly once', () => {
  const chunk = (fileName: string, imports: string[] = [], css: string[] = []) => ({
    type: 'chunk',
    fileName,
    imports,
    viteMetadata: { importedCss: new Set(css) },
  });
  const context = {
    chunk: { fileName: 'a/index.js', dynamicImports: ['a/game-hash.js', 'a/other.js'] },
    bundle: {
      'a/game-hash.js': {
        ...chunk('a/game-hash.js', ['a/renderer.js', 'a/core.js', 'a/index.js'], ['a/ui.css']),
        facadeModuleId: 'C:/work/src/game/app.ts',
        dynamicImports: ['a/rapier.js'],
      },
      'a/renderer.js': chunk('a/renderer.js', ['a/core.js'], ['a/ui.css']),
      'a/core.js': chunk('a/core.js'),
      'a/rapier.js': chunk('a/rapier.js'),
      'a/other.js': chunk('a/other.js'),
      'a/index.js': chunk('a/index.js'),
    },
  } as unknown as IndexHtmlTransformContext;
  const tags = criticalPreloads('', context, './');
  const links = tags.map((tag) => tag.attrs);
  expect(links).toHaveLength(4);
  for (const href of ['./a/game-hash.js', './a/renderer.js', './a/core.js']) {
    expect(links).toContainEqual(
      expect.objectContaining({ href, rel: 'modulepreload', crossorigin: 'anonymous' }),
    );
  }
  expect(links).toContainEqual(
    expect.objectContaining({ href: './a/ui.css', rel: 'preload', as: 'style', crossorigin: 'anonymous' }),
  );
  const html =
    '<link rel="modulepreload" href="/game/a/core.js"><link rel="stylesheet" href="/game/a/ui.css">';
  expect(criticalPreloads(html, context, '/game/').map((tag) => tag.attrs?.href)).toEqual([
    '/game/a/game-hash.js',
    '/game/a/renderer.js',
  ]);
  expect(criticalPreloads('', { ...context, bundle: undefined }, './')).toEqual([]);
  expect(criticalPreloads('', { ...context, chunk: undefined }, './')).toEqual([]);
});

it('delivers the campaign fleet and optional introduction without obsolete upgrades', async () => {
  const configure = runtimeDelivery().config;
  if (typeof configure !== 'function') throw Error('Missing delivery config');
  const config = await configure.call(
    {} as ThisParameterType<typeof configure>,
    {},
    { command: 'serve', mode: 'development' },
  );
  const assets = JSON.parse(config?.define?.__RUNTIME_ASSETS__) as AssetManifest;
  expect(assets['models/campaign-fleet.glb']).toBeDefined();
  expect(assets['models/launcher-01.glb']).toBeDefined();
  expect(assets['textures/terrain/sand.webp']).toBeUndefined();
  for (const path of ['models/desert-fleet.glb', 'models/desert-stealth.glb', 'models/drone-runway.glb'])
    expect(assets[path]).toBeDefined();
  expect(Object.keys(assets).some((path) => path.includes('wx17'))).toBe(false);
  expect(Boolean(assets['intro.webm'])).toBe(existsSync('public/assets/intro.webm'));
});
it.each(['basic', 'full'])('omits the animated scout from %s distribution', async (mode) => {
  const configure = runtimeDelivery(mode).config;
  if (typeof configure !== 'function') throw Error('Missing plugin');
  const config = await configure.call(
    {} as ThisParameterType<typeof configure>,
    {},
    { command: 'serve', mode: 'development' },
  );
  const assets = JSON.parse(config?.define?.__RUNTIME_ASSETS__) as AssetManifest;
  expect(assets['models/scout.glb']).toBeUndefined();
  expect(assets['textures/terrain/sand.webp']).toBeUndefined();
  for (const path of ['models/desert-fleet.glb', 'models/desert-stealth.glb', 'models/drone-runway.glb'])
    expect(assets[path]).toBeDefined();
});
it('includes license notices for the runtime and its bundled codecs in the release', () => {
  const notes = runtimeNotices();
  for (const author of [
    'Jake Archibald',
    'Preact Team',
    'Jason Miller',
    'three.js authors',
    'Arseny Kapoulkine',
    'Arjun Barrett',
    'END OF TERMS AND CONDITIONS',
  ]) {
    expect(notes).toContain(author);
  }
});

it('matches the lightweight loading frame to its documented campaign capture', () => {
  const jpeg = readFileSync('src/game/highland-horizon.jpg');
  expect(jpeg.readUInt16BE(0)).toBe(0xffd8);
  expect(jpeg.length).toBeLessThan(180_000);
  const credits = readFileSync('assets/CREDITS.md', 'utf8');
  expect(credits).toContain(createHash('sha256').update(jpeg).digest('hex'));
});

it('ships one stable compact woodland with near and far forms', async () => {
  const configure = runtimeDelivery().config;
  if (typeof configure !== 'function') throw Error('Missing plugin');
  const config = await configure.call(
    {} as ThisParameterType<typeof configure>,
    {},
    { command: 'build', mode: 'production' },
  );
  const assets = JSON.parse(config?.define?.__RUNTIME_ASSETS__) as AssetManifest;
  expect(Object.keys(assets).filter((path) => path.startsWith('models/vegetation'))).toEqual([
    'models/vegetation-01.glb.pack',
  ]);
  const data = readFileSync('public/assets/models/vegetation-01.glb');
  const nodes = JSON.parse(data.subarray(20, 20 + data.readUInt32LE(12)).toString()).nodes.map(
    (n: { name: string }) => n.name,
  );
  for (const tree of ['Tree_Pine', 'Tree_Broadleaf'])
    for (const suffix of ['', '_B', '_Far', '_B_Far']) expect(nodes).toContain(tree + suffix);
}, 15000);
