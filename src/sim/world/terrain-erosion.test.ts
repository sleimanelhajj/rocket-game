import { erodeTerrain, type ErosionGrid, type ErosionParams } from './terrain-erosion';

// Spec: docs/specs/terrain-erosion.md §3, §9
const N = 41;
const CELL = 10;
const HALF = ((N - 1) * CELL) / 2;

const BASE: ErosionParams = {
  iterations: 20,
  streamK: 0.01,
  areaExponent: 0.5,
  talusSlope: 0.85,
  thermalPasses: 2,
  thermalRate: 0.5,
  minLandM: 1,
  fillEpsilonM: 0.001,
  seaLevelM: 0,
  flowFullAreaM2: 100_000,
  depositFullM: 3,
  alluvialFlowMin: 0.55,
  alluvialSlopeFlat: 0.03,
  alluvialSlopeSteep: 0.12,
  maskBlurPasses: 0,
  protect: null,
};

const grid = (f: (x: number, z: number) => number): ErosionGrid => {
  const heights = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) heights[j * N + i] = f(-HALF + i * CELL, -HALF + j * CELL);
  return { verticesPerSide: N, cellSizeM: CELL, halfExtentM: HALF, heights };
};
const at = (a: Float32Array, i: number, j: number): number => a[j * N + i]!;

/** Ramp falling towards the sea at +z (south edge) with a V valley down the middle (x = 0). */
const valley = grid((x, z) => {
  const ramp = 120 - ((z + HALF) / (2 * HALF)) * 140; // 120 m north → −20 m at the south edge
  return ramp + Math.abs(x) * 0.25 + 3 * Math.sin(x * 0.07 + z * 0.05);
});
/** Island cone with sea around it. */
const cone = grid((x, z) => 150 - Math.hypot(x, z) * 0.9 + 4 * Math.sin(x * 0.11) * Math.cos(z * 0.09));

describe('erodeTerrain', () => {
  it('is deterministic', () => {
    const a = erodeTerrain(cone, BASE);
    const b = erodeTerrain(cone, BASE);
    expect(Array.from(a.heights)).toEqual(Array.from(b.heights));
    expect(Array.from(a.flow)).toEqual(Array.from(b.flow));
    expect(Array.from(a.deposit)).toEqual(Array.from(b.deposit));
  });

  it('does not modify its input', () => {
    const copy = Float32Array.from(cone.heights);
    erodeTerrain(cone, BASE);
    expect(Array.from(cone.heights)).toEqual(Array.from(copy));
  });

  it('never changes sea cells or the map border', () => {
    const r = erodeTerrain(cone, BASE);
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const k = j * N + i;
        const border = i === 0 || j === 0 || i === N - 1 || j === N - 1;
        if (border || cone.heights[k]! <= BASE.seaLevelM) expect(r.heights[k]).toBe(cone.heights[k]);
      }
    }
  });

  it('keeps land above sea level + minLandM', () => {
    const r = erodeTerrain(cone, { ...BASE, streamK: 0.2, iterations: 40 });
    cone.heights.forEach((h, k) => {
      if (h > BASE.seaLevelM + BASE.minLandM) expect(r.heights[k]!).toBeGreaterThanOrEqual(BASE.seaLevelM + BASE.minLandM - 1e-4);
    });
  });

  it('leaves the protected area exactly unchanged', () => {
    const r = erodeTerrain(cone, { ...BASE, streamK: 0.05, protect: { x: 50, z: 0, radiusM: 40, blendM: 40 } });
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const x = -HALF + i * CELL;
        const z = -HALF + j * CELL;
        if (Math.hypot(x - 50, z) <= 40) expect(r.heights[j * N + i]).toBe(cone.heights[j * N + i]);
      }
    }
  });

  it('does not wall in a protected area that sits in a bowl (launch pad)', () => {
    // pad flat at 60 m inside a 100 m plateau: the bowl must not be filled around the pad
    const bowl = grid((x, z) => {
      const d = Math.hypot(x, z);
      const plateau = Math.min(100, 200 - d * 0.9);
      const t = Math.min(1, Math.max(0, (d - 40) / 60));
      return 60 + (plateau - 60) * t * t * (3 - 2 * t);
    });
    const r = erodeTerrain(bowl, { ...BASE, protect: { x: 0, z: 0, radiusM: 40, blendM: 60 } });
    bowl.heights.forEach((h, k) => expect(r.heights[k]!).toBeLessThan(h + 1));
  });

  it('leaves no pits: every land cell has a non-rising path to the sea', () => {
    const pitted = grid((x, z) => 150 - Math.hypot(x, z) * 0.9 - 25 * Math.exp(-((x - 60) ** 2 + (z + 40) ** 2) / 800));
    const r = erodeTerrain(pitted, BASE);
    const drains = new Uint8Array(N * N);
    r.heights.forEach((h, k) => {
      const i = k % N;
      const j = (k - i) / N;
      if (h <= 0 || i === 0 || j === 0 || i === N - 1 || j === N - 1) drains[k] = 1;
    });
    for (let changed = true; changed; ) {
      changed = false;
      for (let k = 0; k < N * N; k++) {
        if (drains[k]) continue;
        const i = k % N;
        const j = (k - i) / N;
        for (let dj = -1; dj <= 1 && !drains[k]; dj++) {
          for (let di = -1; di <= 1; di++) {
            const m = (j + dj) * N + i + di;
            if (drains[m] && r.heights[m]! <= r.heights[k]! + 1e-6) {
              drains[k] = 1;
              changed = true;
              break;
            }
          }
        }
      }
    }
    expect(drains.every((d) => d === 1)).toBe(true);
  });

  it('fills an inland pit and marks it as deposit', () => {
    // 30 m bowl in a 100 m plateau: fills to the rim
    const pitted = grid((x, z) => Math.min(100, 200 - Math.hypot(x, z) * 0.9) - 30 * Math.exp(-(x ** 2 + z ** 2) / 1800));
    const r = erodeTerrain(pitted, { ...BASE, iterations: 1, streamK: 0 });
    const i = (N - 1) / 2;
    const j = (N - 1) / 2;
    expect(at(r.heights, i, j)).toBeGreaterThan(at(pitted.heights, i, j) + 20);
    expect(at(r.deposit, i, j)).toBeGreaterThan(0.9);
  });

  it('cuts the valley floor deeper than its ridges', () => {
    const r = erodeTerrain(valley, BASE);
    const j = 25; // downstream, still on land
    const mid = (N - 1) / 2;
    const cutValley = at(valley.heights, mid, j) - at(r.heights, mid, j);
    const cutRidge = at(valley.heights, 3, j) - at(r.heights, 3, j);
    expect(cutValley).toBeGreaterThan(2);
    expect(cutValley).toBeGreaterThan(cutRidge * 3);
  });

  it('puts the strongest flow on the valley axis, growing downstream', () => {
    const r = erodeTerrain(valley, BASE);
    const mid = (N - 1) / 2;
    let best = -1;
    for (let i = 1; i < N - 1; i++) if (at(r.flow, i, 25) > (best < 0 ? -1 : at(r.flow, best, 25))) best = i;
    expect(Math.abs(best - mid)).toBeLessThanOrEqual(2);
    expect(at(r.flow, best, 25)).toBeGreaterThan(at(r.flow, best, 8));
    expect(at(r.flow, 3, 25)).toBeLessThan(at(r.flow, best, 25));
  });

  it('relaxes slopes steeper than the talus angle into scree', () => {
    const cliff = grid((x) => (x < 0 ? 80 : 20)); // 60 m wall, no sea
    const r = erodeTerrain(cliff, { ...BASE, streamK: 0, iterations: 40, thermalPasses: 4 });
    let maxSlope = 0;
    for (let j = 1; j < N - 1; j++) {
      for (let i = 1; i < N - 2; i++) maxSlope = Math.max(maxSlope, Math.abs(at(r.heights, i + 1, j) - at(r.heights, i, j)) / CELL);
    }
    expect(maxSlope).toBeLessThan(BASE.talusSlope + 0.25);
    const foot = (N - 1) / 2 + 1; // first cell below the wall
    expect(at(r.deposit, foot, 20)).toBeGreaterThan(0.3);
  });

  it('smooths the masks with maskBlurPasses (no speckle on flat valley floors)', () => {
    const roughness = (m: Float32Array): number => {
      let sum = 0;
      for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 2; i++) sum += Math.abs(at(m, i + 1, j) - at(m, i, j));
      return sum;
    };
    const sharp = erodeTerrain(valley, BASE);
    const soft = erodeTerrain(valley, { ...BASE, maskBlurPasses: 2 });
    expect(roughness(soft.flow)).toBeLessThan(roughness(sharp.flow) * 0.8);
    expect(Array.from(soft.heights)).toEqual(Array.from(sharp.heights));
  });

  it('returns masks in [0, 1] and zero masks on the sea', () => {
    const r = erodeTerrain(cone, { ...BASE, maskBlurPasses: 2 });
    for (let k = 0; k < N * N; k++) {
      for (const v of [r.flow[k]!, r.deposit[k]!]) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
      }
      if (cone.heights[k]! <= 0) {
        expect(r.flow[k]).toBe(0);
        expect(r.deposit[k]).toBe(0);
      }
    }
  });
});
