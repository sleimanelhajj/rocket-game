import { ENVIRONMENT_CONFIG } from '@/config/environment';
import { createSandboxWorld, createWorldFromHeightmap } from './sandbox-world';
import { heightAtVertex } from './heightfield';

describe('createSandboxWorld', () => {
  const world = createSandboxWorld();

  it('exposes the WorldQuery contract from config', () => {
    expect(world.seaLevel).toBe(ENVIRONMENT_CONFIG.seaLevelM);
    expect(world.halfExtent).toBe(ENVIRONMENT_CONFIG.halfExtentM);
  });

  it('groundHeightAt matches the heightfield at grid vertices', () => {
    const hf = world.heightfield;
    for (const [i, j] of [
      [0, 0],
      [37, 120],
      [100, 100],
      [199, 3],
    ] as const) {
      const x = -hf.halfExtentM + i * hf.cellSizeM;
      const z = -hf.halfExtentM + j * hf.cellSizeM;
      expect(world.groundHeightAt(x, z)).toBeCloseTo(heightAtVertex(hf, i, j), 4);
    }
  });

  it('reports the launch pad on flat ground above sea level', () => {
    const pad = world.launchPad;
    expect(pad.heightM).toBeGreaterThan(world.seaLevel);
    expect(world.groundHeightAt(pad.x, pad.z)).toBeCloseTo(pad.heightM, 2);
  });

  it('returns the edge height far outside the map', () => {
    const e = world.halfExtent;
    expect(world.groundHeightAt(1e6, 0)).toBeCloseTo(world.groundHeightAt(e, 0));
    expect(world.groundHeightAt(5000, -5000)).toBeLessThan(world.seaLevel);
  });

  it('uses the given seed', () => {
    const other = createSandboxWorld(ENVIRONMENT_CONFIG, 12345);
    expect(Array.from(other.heightfield.heights)).not.toEqual(Array.from(world.heightfield.heights));
  });
});

describe('createWorldFromHeightmap', () => {
  const n = 5;
  const heights = new Float32Array(n * n).map((_, k) => k);
  const hf = { cellsPerSide: n - 1, verticesPerSide: n, cellSizeM: 50, halfExtentM: 100, heights };
  const meta = {
    format: 'u16le' as const,
    version: 1,
    verticesPerSide: n,
    halfExtentM: 100,
    minHeightM: 0,
    maxHeightM: 24,
    seaLevelM: 2,
    launchPad: { x: 10, z: -20, heightM: 8, flatRadiusM: 30 },
  };
  const world = createWorldFromHeightmap(meta, hf);

  it('uses the authored heightfield for collision', () => {
    expect(world.heightfield).toBe(hf);
    expect(world.groundHeightAt(-100, -100)).toBe(0);
    expect(world.groundHeightAt(100, 100)).toBe(24);
  });

  it('takes sea level, extent and launch pad from the metadata', () => {
    expect(world.seaLevel).toBe(2);
    expect(world.halfExtent).toBe(100);
    expect(world.launchPad).toEqual({ x: 10, z: -20, heightM: 8, flatRadiusM: 30 });
    expect(world.source).toBe('authored');
  });
});
