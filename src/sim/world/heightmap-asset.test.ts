import { encodeHeightmapU16, parseHeightmapAsset, type HeightmapMeta } from './heightmap-asset';
import { sampleHeightBilinear } from './heightfield';

const meta = (o: Partial<HeightmapMeta> = {}): HeightmapMeta => ({
  format: 'u16le',
  version: 1,
  verticesPerSide: 3,
  halfExtentM: 10,
  minHeightM: -20,
  maxHeightM: 100,
  seaLevelM: 0,
  launchPad: { x: 0, z: 0, heightM: 8, flatRadiusM: 5 },
  ...o,
});

describe('heightmap asset', () => {
  const heights = new Float32Array([-20, 0, 100, 10, 8, 50, 30, 40, -5]);

  it('round-trips heights within quantization error', () => {
    const m = meta();
    const hf = parseHeightmapAsset(m, encodeHeightmapU16(heights, m));
    const step = (m.maxHeightM - m.minHeightM) / 65535;
    heights.forEach((h, k) => expect(Math.abs((hf.heights[k] ?? NaN) - h)).toBeLessThanOrEqual(step));
  });

  it('derives grid dimensions from the metadata', () => {
    const m = meta();
    const hf = parseHeightmapAsset(m, encodeHeightmapU16(heights, m));
    expect(hf.verticesPerSide).toBe(3);
    expect(hf.cellsPerSide).toBe(2);
    expect(hf.cellSizeM).toBe(10);
    expect(hf.halfExtentM).toBe(10);
  });

  it('maps row j to world z (row-major by z)', () => {
    const m = meta();
    const hf = parseHeightmapAsset(m, encodeHeightmapU16(heights, m));
    // vertex (i=2, j=0) is at x=+10, z=-10 → heights[2] = 100
    expect(sampleHeightBilinear(hf, 10, -10)).toBeCloseTo(100, 1);
    // vertex (i=0, j=2) is at x=-10, z=+10 → heights[6] = 30
    expect(sampleHeightBilinear(hf, -10, 10)).toBeCloseTo(30, 1);
  });

  it('decodes little-endian samples', () => {
    const m = meta({ verticesPerSide: 2, minHeightM: 0, maxHeightM: 65535 });
    const buf = new Uint8Array([0x01, 0x00, 0x00, 0x01, 0xff, 0xff, 0x00, 0x00]).buffer;
    expect(Array.from(parseHeightmapAsset(m, buf).heights)).toEqual([1, 256, 65535, 0]);
  });

  it.each([
    ['wrong format', meta({ format: 'f32' as never })],
    ['wrong version', meta({ version: 2 })],
    ['too few vertices', meta({ verticesPerSide: 1 })],
    ['non-integer vertices', meta({ verticesPerSide: 2.5 })],
    ['empty range', meta({ maxHeightM: -20 })],
  ])('rejects %s', (_name, m) => {
    expect(() => parseHeightmapAsset(m, new ArrayBuffer(18))).toThrow();
  });

  it('rejects a buffer of the wrong length', () => {
    expect(() => parseHeightmapAsset(meta(), new ArrayBuffer(10))).toThrow(/length/);
  });
});
