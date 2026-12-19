import { detailQueue, resolveAsset, type AssetManifest } from './runtime-assets';

const manifest: AssetManifest = {
  'textures/test.webp': { original: 'a/test.webp', high: 'b/test.webp', medium: 'c/test.webp' },
  'textures/orm.webp': { original: 'd/orm.webp', high: 'e/orm.webp' },
  'models/test.glb.pack': { original: 'f/test.glb.pack' },
  'models/test.glb': { original: 'g/test.glb' },
};

it('selects variants per quality while keeping shared artwork and complete raw fallbacks', () => {
  for (const [quality, hash] of [
    ['ultra', 'a'],
    ['high', 'b'],
    ['medium', 'c'],
    ['low', 'c'],
  ] as const) {
    expect(resolveAsset('/assets/textures/test.webp', '/', manifest, quality)).toBe(
      '/assets/' + hash + '/test.webp',
    );
    expect(resolveAsset('/assets/models/test.glb.pack', '/', manifest, quality)).toBe(
      '/assets/f/test.glb.pack',
    );
    expect(resolveAsset('/assets/models/test.glb', '/', manifest, quality)).toBe('/assets/g/test.glb');
  }
  expect(resolveAsset('/assets/textures/orm.webp', '/', manifest, 'medium')).toBe('/assets/e/orm.webp');
});

it('resolves root or nested asset paths once and leaves embedded and unknown URLs alone', () => {
  const url = (path: string) => resolveAsset(path, '/game/', manifest, 'high');
  const result = '/game/assets/b/test.webp';
  expect(url('/game/assets/textures/test.webp')).toBe(result);
  expect(url('/assets/textures/test.webp')).toBe(result);
  for (const path of [
    result,
    'blob:https://example.com/file',
    '/assets/unknown.webp',
    'https://example.com/assets/textures/test.webp',
  ]) {
    expect(url(path)).toBe(path);
  }
});

it('admits one optional job per paint window and keeps urgent work ahead of refinements', async () => {
  const frames: (() => void)[] = [];
  const queue = detailQueue((next) => frames.push(next));
  const started: string[] = [];
  const first = queue.request(3).then(() => started.push('terrain'));
  const urgent = queue.request(0).then(() => started.push('local'));
  const last = queue.request(3).then(() => started.push('remote'));
  expect(frames).toHaveLength(0);
  queue.release();
  queue.release();
  expect(frames).toHaveLength(1);
  frames.shift()!();
  await urgent;
  expect(started).toEqual(['local']);
  frames.shift()!();
  await first;
  frames.shift()!();
  await last;
  expect(started).toEqual(['local', 'terrain', 'remote']);
  expect(frames).toHaveLength(0);
});

it('serves a packed-only build relative to a nested page and skips nonexistent raw requests', () => {
  const packs = { 'models/test.glb.pack': { original: 'f/test.glb.pack' } };
  const url = (path: string) => resolveAsset(path, './', packs, 'ultra');
  expect(url('/assets/models/test.glb.pack')).toBe('./assets/f/test.glb.pack');
  expect(url('./assets/models/test.glb.pack')).toBe('./assets/f/test.glb.pack');
  expect(() => url('/assets/models/test.glb')).toThrow('Unavailable packed asset');
});

it('holds heavy scenery through flight without delaying active targets', async () => {
  const frames: (() => void)[] = [];
  const queue = detailQueue((next) => frames.push(next));
  const started: string[] = [];
  queue.release();
  const trees = queue.request(2, true).then(() => started.push('trees'));
  queue.inFlight(true);
  frames.shift()!();
  await Promise.resolve();
  expect(started).toEqual([]);
  const target = queue.request(2).then(() => started.push('target'));
  frames.shift()!();
  await target;
  expect(started).toEqual(['target']);
  expect(frames).toHaveLength(0);
  queue.inFlight(false);
  frames.shift()!();
  await trees;
  expect(started).toEqual(['target', 'trees']);
});

it('reserves the first-play budget for models ahead of optional terrain strata', async () => {
  const frames: (() => void)[] = [];
  const queue = detailQueue((cb) => frames.push(cb));
  const seen: string[] = [];
  queue.release(true);
  const textures = queue.request(3, false, true).then(() => seen.push('strata'));
  const buildings = queue.request(4).then(() => seen.push('buildings'));
  frames.shift()!();
  await Promise.resolve();
  expect(seen).toEqual(['buildings']);
  await buildings;
  expect(frames.length).toBe(0);
  queue.release();
  frames.shift()!();
  await textures;
  expect(seen).toEqual(['buildings', 'strata']);
});
