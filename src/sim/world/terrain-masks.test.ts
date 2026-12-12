import { encodeTerrainMasks, maskAtVertex, parseTerrainMasks, type TerrainMasksMeta } from './terrain-masks';

// Spec: docs/specs/terrain-erosion.md §5
const meta: TerrainMasksMeta = { format: 'u8x2', channels: ['flow', 'deposit'], file: 'x.masks.u8' };
const masks = { verticesPerSide: 3, flow: new Float32Array([0, 0.5, 1, 0, 0, 0, 0.2, 0, 1]), deposit: new Float32Array(9).fill(0.25) };
const bytes = (m = masks): ArrayBuffer => encodeTerrainMasks(m);

describe('terrain masks', () => {
  it('round-trips within byte quantisation', () => {
    const m = parseTerrainMasks(meta, 3, bytes());
    expect(m.verticesPerSide).toBe(3);
    masks.flow.forEach((v, k) => expect(m.flow[k]).toBeCloseTo(v, 2));
    masks.deposit.forEach((v, k) => expect(m.deposit[k]).toBeCloseTo(v, 2));
  });

  it('stores interleaved [flow, deposit] bytes', () => {
    const b = new Uint8Array(bytes());
    expect(b.length).toBe(18);
    expect([b[2], b[3]]).toEqual([128, 64]);
    expect(b[4]).toBe(255);
  });

  it('reads a vertex', () => {
    const m = parseTerrainMasks(meta, 3, bytes());
    const v = maskAtVertex(m, 2, 0);
    expect(v.flow).toBeCloseTo(1, 2);
    expect(v.deposit).toBeCloseTo(0.25, 2);
  });

  it('rejects a wrong format, channel list or length', () => {
    expect(() => parseTerrainMasks({ ...meta, format: 'u16' as 'u8x2' }, 3, bytes())).toThrow(/format/);
    expect(() => parseTerrainMasks({ ...meta, channels: ['deposit', 'flow'] as unknown as TerrainMasksMeta['channels'] }, 3, bytes())).toThrow(/channels/);
    expect(() => parseTerrainMasks(meta, 4, bytes())).toThrow(/length/);
  });
});
