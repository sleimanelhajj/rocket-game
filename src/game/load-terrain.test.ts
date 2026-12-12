import { encodeHeightmapU16, encodeTerrainMasks, type HeightmapMeta } from '@/sim';
import { loadTerrainWorld, TERRAIN_ASSET } from './load-terrain';

const meta: HeightmapMeta = {
  format: 'u16le',
  version: 1,
  verticesPerSide: 3,
  halfExtentM: 100,
  minHeightM: 0,
  maxHeightM: 50,
  seaLevelM: 0,
  launchPad: { x: 0, z: 0, heightM: 8, flatRadiusM: 20 },
};
const buf = encodeHeightmapU16(new Float32Array(9).fill(8), meta);

type Res = { ok: boolean; status: number; json(): Promise<unknown>; arrayBuffer(): Promise<ArrayBuffer> };
const res = (body: unknown, ok = true): Res => ({
  ok,
  status: ok ? 200 : 404,
  json: async () => body,
  arrayBuffer: async () => body as ArrayBuffer,
});

describe('loadTerrainWorld', () => {
  it('builds an authored world from the JSON + u16 asset pair', async () => {
    const fetchFn = vi.fn(async (url: string) => (url.endsWith('.json') ? res(meta) : res(buf)));
    const world = await loadTerrainWorld(fetchFn);
    expect(world.source).toBe('authored');
    expect(world.halfExtent).toBe(100);
    expect(fetchFn).toHaveBeenCalledWith(TERRAIN_ASSET.metaUrl);
    expect(fetchFn).toHaveBeenCalledWith(TERRAIN_ASSET.dataUrl);
  });

  it('falls back to the procedural island when a file is missing', async () => {
    const onFallback = vi.fn();
    const world = await loadTerrainWorld(async () => res(null, false), onFallback);
    expect(world.source).toBe('procedural');
    expect(onFallback).toHaveBeenCalledOnce();
  });

  it('falls back when the asset is invalid', async () => {
    const bad = { ...meta, version: 99 };
    const world = await loadTerrainWorld(async (url: string) => (url.endsWith('.json') ? res(bad) : res(buf)), () => {});
    expect(world.source).toBe('procedural');
  });

  const withMasks: HeightmapMeta = { ...meta, masks: { format: 'u8x2', channels: ['flow', 'deposit'], file: 'island-01.masks.u8' } };
  const maskBuf = encodeTerrainMasks({ verticesPerSide: 3, flow: new Float32Array(9).fill(0.5), deposit: new Float32Array(9) });

  it('loads the erosion masks next to the metadata when declared', async () => {
    const fetchFn = vi.fn(async (url: string) =>
      url.endsWith('.json') ? res(withMasks) : url.endsWith('.masks.u8') ? res(maskBuf) : res(buf),
    );
    const world = await loadTerrainWorld(fetchFn);
    expect(fetchFn).toHaveBeenCalledWith('/assets/terrain/island-01.masks.u8');
    expect(world.masks?.flow[4]).toBeCloseTo(0.5, 2);
  });

  it('keeps the authored world without masks when the mask file fails', async () => {
    const onFallback = vi.fn();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const fetchFn = async (url: string) =>
      url.endsWith('.json') ? res(withMasks) : url.endsWith('.masks.u8') ? res(null, false) : res(buf);
    const world = await loadTerrainWorld(fetchFn, onFallback);
    expect(world.source).toBe('authored');
    expect(world.masks).toBeNull();
    expect(onFallback).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('has no masks when the metadata declares none', async () => {
    const world = await loadTerrainWorld(async (url: string) => (url.endsWith('.json') ? res(meta) : res(buf)));
    expect(world.masks).toBeNull();
  });
});
