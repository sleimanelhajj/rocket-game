import { ENVIRONMENT_CONFIG } from '@/config/environment';
import { generateHeightfield, heightAtVertex, sampleHeight, sampleHeightBilinear, type Heightfield } from './heightfield';

const cfg = ENVIRONMENT_CONFIG;

/** 2×2-cell synthetic heightfield, 10 m cells, centred on origin (x,z in [-10, 10]). */
function syntheticField(): Heightfield {
  // row-major by z (j), then x (i)
  // j=0: 0 10 20 | j=1: 5 15 25 | j=2: 10 20 60
  return {
    cellsPerSide: 2,
    verticesPerSide: 3,
    cellSizeM: 10,
    halfExtentM: 10,
    heights: new Float32Array([0, 10, 20, 5, 15, 25, 10, 20, 60]),
  };
}

describe('heightfield generation', () => {
  const hf = generateHeightfield(cfg, cfg.seed);

  it('has the configured grid layout', () => {
    expect(hf.cellsPerSide).toBe(cfg.cellsPerSide);
    expect(hf.verticesPerSide).toBe(cfg.cellsPerSide + 1);
    expect(hf.heights.length).toBe((cfg.cellsPerSide + 1) ** 2);
    expect(hf.cellSizeM).toBeCloseTo((2 * cfg.halfExtentM) / cfg.cellsPerSide);
  });

  it('is deterministic for the same seed', () => {
    const again = generateHeightfield(cfg, cfg.seed);
    expect(Array.from(again.heights)).toEqual(Array.from(hf.heights));
  });

  it('differs for a different seed', () => {
    const other = generateHeightfield(cfg, cfg.seed + 1);
    let diff = 0;
    for (let k = 0; k < hf.heights.length; k++)
      diff += Math.abs((other.heights[k] ?? 0) - (hf.heights[k] ?? 0));
    expect(diff / hf.heights.length).toBeGreaterThan(1);
  });

  it('is flat at pad height inside the launch area', () => {
    const pad = cfg.launchPad;
    const r = pad.flatRadiusM;
    for (let a = 0; a < 16; a++) {
      for (const f of [0, 0.25, 0.5, 0.75, 0.99]) {
        const ang = (a / 16) * Math.PI * 2;
        const x = pad.centerX + Math.cos(ang) * r * f;
        const z = pad.centerZ + Math.sin(ang) * r * f;
        expect(sampleHeightBilinear(hf, x, z)).toBeCloseTo(pad.heightM, 2);
      }
    }
  });

  it('contains sea (below sea level) and hills', () => {
    let min = Infinity;
    let max = -Infinity;
    let below = 0;
    for (const h of hf.heights) {
      min = Math.min(min, h);
      max = Math.max(max, h);
      if (h < cfg.seaLevelM) below++;
    }
    expect(min).toBeLessThan(cfg.seaLevelM);
    expect(max).toBeGreaterThan(cfg.seaLevelM + 80);
    expect(below / hf.heights.length).toBeGreaterThan(0.2);
    expect(below / hf.heights.length).toBeLessThan(0.8);
  });

  it('keeps every map edge under water', () => {
    const n = hf.verticesPerSide;
    for (let k = 0; k < n; k++) {
      expect(heightAtVertex(hf, k, 0)).toBeLessThan(cfg.seaLevelM);
      expect(heightAtVertex(hf, k, n - 1)).toBeLessThan(cfg.seaLevelM);
      expect(heightAtVertex(hf, 0, k)).toBeLessThan(cfg.seaLevelM);
      expect(heightAtVertex(hf, n - 1, k)).toBeLessThan(cfg.seaLevelM);
    }
  });
});

describe('sampleHeight', () => {
  const play = syntheticField();
  const distance: Heightfield = { ...play, interpolation: 'triangles' };

  it('uses the rendered diagonal and both adjacent faces on the Distance Run grid', () => {
    // Last cell, corners 15, 25, 20, 60. Its centre lies halfway from 15 to 60.
    expect(sampleHeight(distance, 5, 5)).toBe(37.5);
    expect(sampleHeight(distance, 7.5, 2.5)).toBe(31.25);
    expect(sampleHeight(distance, 2.5, 7.5)).toBe(28.75);
  });

  it('clamps triangle queries to the same outer edges and vertices as Play', () => {
    expect(sampleHeight(distance, 0, 0)).toBe(15);
    expect(sampleHeight(distance, 10, 10)).toBe(60);
    expect(sampleHeight(distance, 100, 5)).toBe(42.5);
    expect(sampleHeight(distance, 5, 100)).toBe(40);
    expect(sampleHeight(distance, -100, -100)).toBe(0);
  });

  it('retains the Play blend by default and permits explicit bilinear samples', () => {
    expect(sampleHeight(play, 5, 5)).toBe(30);
    expect(sampleHeight({ ...play, interpolation: 'bilinear' }, 5, 5)).toBe(30);
    expect(sampleHeightBilinear(distance, 5, 5)).toBe(30);
  });
});

describe('sampleHeightBilinear', () => {
  const hf = syntheticField();

  it('returns stored heights exactly at grid points', () => {
    expect(sampleHeightBilinear(hf, -10, -10)).toBeCloseTo(0);
    expect(sampleHeightBilinear(hf, 0, -10)).toBeCloseTo(10);
    expect(sampleHeightBilinear(hf, 10, 0)).toBeCloseTo(25);
    expect(sampleHeightBilinear(hf, 10, 10)).toBeCloseTo(60);
    expect(sampleHeightBilinear(hf, 0, 0)).toBeCloseTo(15);
  });

  it('interpolates linearly along cell edges', () => {
    expect(sampleHeightBilinear(hf, -5, -10)).toBeCloseTo(5);
    expect(sampleHeightBilinear(hf, -10, -5)).toBeCloseTo(2.5);
  });

  it('interpolates bilinearly inside a cell', () => {
    // cell (1,1): corners 15, 25, 20, 60; centre = mean = 30
    expect(sampleHeightBilinear(hf, 5, 5)).toBeCloseTo(30);
    // (x=7.5, z=2.5): u=0.75, v=0.25 → lerp(lerp(15,25,.75), lerp(20,60,.75), .25) = lerp(22.5, 50, .25) = 29.375
    expect(sampleHeightBilinear(hf, 7.5, 2.5)).toBeCloseTo(29.375);
  });

  it('clamps queries outside the map to the edge', () => {
    expect(sampleHeightBilinear(hf, 500, 500)).toBeCloseTo(60);
    expect(sampleHeightBilinear(hf, -500, -500)).toBeCloseTo(0);
    expect(sampleHeightBilinear(hf, 0, -999)).toBeCloseTo(10);
    expect(sampleHeightBilinear(hf, 999, -5)).toBeCloseTo(sampleHeightBilinear(hf, 10, -5));
  });
});
