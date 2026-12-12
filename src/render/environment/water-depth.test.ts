import type { Heightfield } from '@/sim/world/heightfield';
import { buildWaterDepthData } from './water-depth';

const hf = (heights: number[]): Heightfield => ({
  cellsPerSide: 1,
  verticesPerSide: 2,
  cellSizeM: 10,
  halfExtentM: 5,
  heights: Float32Array.from(heights),
});

describe('buildWaterDepthData', () => {
  it('maps land to 0, deeper than deepAtM to 255, linear in between', () => {
    const d = buildWaterDepthData(hf([12, 0, -13, -40]), 0, 26);
    expect(Array.from(d)).toEqual([0, 0, 128, 255]);
  });
  it('is relative to sea level', () => {
    const d = buildWaterDepthData(hf([5, 3, -21, 10]), 5, 26);
    expect(Array.from(d)).toEqual([0, 20, 255, 0]);
  });
  it('has one byte per heightfield vertex', () => {
    expect(buildWaterDepthData(hf([0, 0, 0, 0]), 0, 10).length).toBe(4);
  });
});

import { surfProfile } from '@/config/ocean';
it('only adds the outer surf line and longer shelf on High and Ultra', () => {
  expect(surfProfile('medium')).toEqual({ outer: 0, shelfM: 4 });
  expect(surfProfile('simple').outer).toBe(0);
  expect(surfProfile('high')).toEqual({ outer: 0.35, shelfM: 5 });
  expect(surfProfile('ultra').outer).toBe(0.35);
});
