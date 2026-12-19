import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { loadTerrainWorld } from './load-terrain';
import { applySurface, loadIsland, loadOuterSurfaces, unpackContact } from './stream-island';
import { createStartupDownloads } from './startup-downloads';

const raw = (suffix: string) =>
  gunzipSync(readFileSync('public/assets/terrain/island-01-' + suffix + '.gzbin'));
const asBytes = (field?: Float32Array) => Buffer.from(field!.buffer as ArrayBuffer);

it('decodes the streamed contact file once and counts compressed bytes without fetching fallback files', async () => {
  const contact = readFileSync('public/assets/terrain/island-01-contact.gzbin');
  const fetcher = vi.fn(async () => new Response(contact));
  vi.stubGlobal('fetch', fetcher);
  const report = vi.fn();
  const downloads = createStartupDownloads(report);
  try {
    const { streamed, world } = await loadIsland(downloads);
    expect(streamed).toBe(true);
    expect(fetcher).toHaveBeenCalledOnce();
    expect(report).toHaveBeenLastCalledWith(contact.byteLength, 1);
    const expected = unpackContact(raw('contact'));
    expect(asBytes(world.heightfield.heights).equals(asBytes(expected.heightfield.heights))).toBe(true);
    expect(asBytes(world.masks?.flow).equals(asBytes(expected.masks?.flow))).toBe(true);
  } finally {
    downloads.finish();
    vi.unstubAllGlobals();
  }
});
it('falls back to the authored island when the contact stream is corrupt', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.stubGlobal(
    'fetch',
    async (path: string) =>
      new Response(path.endsWith('.gzbin') ? Uint8Array.of(1) : readFileSync('public' + path)),
  );
  const downloads = createStartupDownloads(vi.fn());
  try {
    const { streamed, world } = await loadIsland(downloads);
    expect(streamed).toBe(false);
    expect(warn).toHaveBeenCalledOnce();
    expect(world.source).toBe('authored');
  } finally {
    downloads.finish();
    warn.mockRestore();
    vi.unstubAllGlobals();
  }
});

it('delivers all original contact samples at boot and reconstructs each cosmetic band losslessly', async () => {
  const original = await loadTerrainWorld(async (path) => new Response(readFileSync('public' + path)));
  const world = unpackContact(raw('contact'));
  expect(world.launchPad).toEqual(original.launchPad);
  expect(asBytes(world.heightfield.heights).equals(asBytes(original.heightfield.heights))).toBe(true);
  expect(asBytes(world.masks?.flow).equals(asBytes(original.masks?.flow))).toBe(true);
  const before = asBytes(world.masks?.deposit);
  expect(before.equals(asBytes(original.masks?.deposit))).toBe(false);
  expect(() => applySurface(world, Uint8Array.of(0), 1)).toThrow();
  for (let i = 1; i <= 3; i++) applySurface(world, raw('surface-' + i), i);
  expect(asBytes(world.masks?.deposit).equals(asBytes(original.masks?.deposit))).toBe(true);
  expect(asBytes(world.heightfield.heights).equals(asBytes(original.heightfield.heights))).toBe(true);
});

it('finishes the other rings before retrying a stalled patch and stops on disposal', async () => {
  const original = unpackContact(raw('contact'));
  const order: number[] = [];
  const stop = new AbortController();
  const fetcher = vi.fn(async (path: string) => {
    const band = Number(path.match(/surface-(\d+)/)?.[1]);
    order.push(band);
    if (order.length === 1) throw new Error('network timeout');
    return new Response(readFileSync('public' + path));
  });
  vi.stubGlobal('fetch', fetcher);
  try {
    await loadOuterSurfaces(original, stop.signal);
    stop.abort();
    await loadOuterSurfaces(original, stop.signal);
    expect(order).toEqual([1, 2, 3, 1]);
  } finally {
    vi.unstubAllGlobals();
  }
});
