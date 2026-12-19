// Validates the shipped Blender-authored island (docs/specs/terrain-authoring.md §8).
import { readFileSync } from 'node:fs';
import { parseHeightmapAsset, parseTerrainMasks, createWorldFromHeightmap, type HeightmapMeta } from '@/sim';
import { createDistanceWorld } from '@/sim/world';
import { distanceRelief } from '@/sim/world/distance-relief';
import { sampleHeight } from '@/sim/world/heightfield';
import { NEUTRAL_CONTROLS } from '@/core';
import { LAUNCHER_CONFIG } from '@/config/launcher';
import { ArcRun } from '@/sim/arc-run';
import { DEFAULT_CAREER, PRICES, payout, upgradeProgress } from '@/config/career';
import { computeLauncherPose } from '@/game/session';

const dir = 'public/assets/terrain/';
const meta = JSON.parse(readFileSync(dir + 'island-01.json', 'utf8')) as HeightmapMeta;
const bytes = readFileSync(dir + 'island-01.u16');
const hf = parseHeightmapAsset(
  meta,
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
);
const mb = readFileSync(dir + meta.masks!.file);
const masks = parseTerrainMasks(
  meta.masks!,
  hf.verticesPerSide,
  mb.buffer.slice(mb.byteOffset, mb.byteOffset + mb.byteLength),
);
const world = createWorldFromHeightmap(meta, hf, masks);

describe('island-01 asset', () => {
  it('matches the spec grid (10 km, 10 m cells)', () => {
    expect(hf.cellsPerSide).toBe(1000);
    expect(hf.cellSizeM).toBe(10);
    expect(world.halfExtent).toBe(5000);
  });

  it('puts the launch pad on the southern plain', () => {
    expect(world.launchPad.x).toBeCloseTo(0);
    expect(world.launchPad.z).toBeCloseTo(2600);
    expect(world.launchPad.flatRadiusM).toBeGreaterThanOrEqual(80);
  });

  it('has a launch pad that is flat at its stated height', () => {
    const { x, z, heightM, flatRadiusM } = world.launchPad;
    for (let a = 0; a < 16; a++) {
      for (const r of [0, flatRadiusM * 0.5, flatRadiusM]) {
        const ang = (a / 16) * Math.PI * 2;
        expect(world.groundHeightAt(x + r * Math.cos(ang), z + r * Math.sin(ang))).toBeCloseTo(heightM, 1);
      }
    }
  });

  it('is an island: sea all around the map edge, land and mountains inside', () => {
    const e = world.halfExtent - 1;
    for (const [x, z] of [
      [-e, -e],
      [e, -e],
      [-e, e],
      [e, e],
      [0, e],
      [0, -e],
    ] as const) {
      expect(world.groundHeightAt(x, z)).toBeLessThan(world.seaLevel);
    }
    expect(hf.heights.reduce((m, h) => Math.max(m, h), -Infinity)).toBeGreaterThan(550);
    // ≥ 1 km open sea at the edges
    for (let t = -4900; t <= 4900; t += 700) {
      for (const [x, z] of [
        [t, -4100],
        [t, 4100],
        [-4100, t],
        [4100, t],
      ] as const) {
        expect(world.groundHeightAt(x, z)).toBeLessThan(world.seaLevel);
      }
    }
  });

  it('has land spanning at least 7 km north–south through the pad', () => {
    let first = Infinity;
    let last = -Infinity;
    for (let z = -5000; z <= 5000; z += 50) {
      if (world.groundHeightAt(0, z) > world.seaLevel) {
        first = Math.min(first, z);
        last = Math.max(last, z);
      }
    }
    expect(last - first).toBeGreaterThan(7000);
  });

  it('puts the mountain ridge in the north (game −Z)', () => {
    let northMax = -Infinity;
    for (let x = -2500; x <= 2500; x += 100) northMax = Math.max(northMax, world.groundHeightAt(x, -2200));
    expect(northMax).toBeGreaterThan(450);
    expect(world.groundHeightAt(0, 2000)).toBeLessThan(120);
  });

  describe('erosion (terrain-erosion.md §9)', () => {
    const baseMeta = JSON.parse(
      readFileSync('assets-src/terrain/island-01.base.json', 'utf8'),
    ) as HeightmapMeta;
    const baseBytes = readFileSync('assets-src/terrain/island-01.base.u16');
    const base = parseHeightmapAsset(
      baseMeta,
      baseBytes.buffer.slice(baseBytes.byteOffset, baseBytes.byteOffset + baseBytes.byteLength),
    );

    it('ships flow + deposit masks declared in the metadata', () => {
      expect(meta.masks?.format).toBe('u8x2');
      let land = 0;
      let channel = 0;
      hf.heights.forEach((h, k) => {
        if (h <= world.seaLevel) return;
        land++;
        if (masks.flow[k]! > 0.5) channel++;
      });
      const share = channel / land;
      expect(share).toBeGreaterThan(0.01);
      expect(share).toBeLessThan(0.15);
    });

    it('is eroded relative to the Blender base shape', () => {
      let sum = 0;
      let land = 0;
      let deepest = 0;
      base.heights.forEach((b, k) => {
        if (b <= world.seaLevel) return;
        const d = b - hf.heights[k]!;
        sum += Math.abs(d);
        land++;
        deepest = Math.max(deepest, d);
      });
      expect(sum / land).toBeGreaterThan(1);
      expect(deepest).toBeGreaterThan(15);
    });
  });
});

const course = createDistanceWorld(world);

describe('Distance Run relief on Island 01', () => {
  const { x, z, heightM, flatRadiusM } = course.launchPad;
  it('restores the original foothills, western shoulder, saddle and skyline at playable distances', () => {
    expect(course.halfExtent).toBe(20000);
    expect([x, z]).toEqual([0, 10400]);
    expect(course.heightfield.cellSizeM).toBe(40);
    expect(course.heightfield.heights.length).toBe(hf.heights.length);
    // Check the original hills before the settlement margins blend into them.
    const relief = { ...course.heightfield, heights: distanceRelief(world, 4) };
    for (const [dx, ahead] of [
      [-160, 800],
      [-600, 3360],
      [-1320, 4600],
      [2440, 4480],
    ] as const) {
      const old = world.groundHeightAt(world.launchPad.x + dx, world.launchPad.z - ahead);
      expect(sampleHeight(relief, x + dx, z - ahead), String(dx)).toBeCloseTo(old, 1);
    }
    expect(course.groundHeightAt(x - 2300, z - 4100)).toBeGreaterThan(300);
    // The Westburn plaza now covers part of the ridge. Check the remaining skyline.
    let peak = 0;
    for (let dx = -2400; dx <= 0; dx += 100)
      for (let ahead = 4000; ahead <= 5000; ahead += 100)
        if (Math.hypot(dx, ahead) <= 5000) peak = Math.max(peak, course.groundHeightAt(x + dx, z - ahead));
    expect(peak).toBeGreaterThan(600);
    for (let i = 0; i < 32; i++) {
      expect(course.groundHeightAt(x + flatRadiusM * Math.cos(i), z + flatRadiusM * Math.sin(i))).toBeCloseTo(
        heightM,
        2,
      );
    }
  });

  it('fits the playable coast within 15 km, keeps base data intact and rebuilds identical relief', () => {
    const next = createDistanceWorld(world);
    const original = parseHeightmapAsset(
      meta,
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    );
    const derived = course.heightfield.heights;
    expect(course.masks).toBe(world.masks);
    expect(derived).not.toBe(hf.heights);
    expect(hf.heights.every((h, k) => h === original.heights[k])).toBe(true);
    expect(derived.every((h, k) => Number.isFinite(h) && next.heightfield.heights[k] === h)).toBe(true);
    const n = hf.verticesPerSide;
    let north = Infinity,
      south = -Infinity,
      east = -Infinity,
      west = Infinity;
    for (let k = 0; k < derived.length; k++) {
      if (derived[k]! <= course.seaLevel) continue;
      const xx = (k % n) * 40 - 20000,
        zz = Math.floor(k / n) * 40 - 20000;
      north = Math.min(north, zz);
      south = Math.max(south, zz);
      west = Math.min(west, xx);
      east = Math.max(east, xx);
    }
    expect(south - north).toBeLessThanOrEqual(15000);
    expect(south - north).toBeGreaterThan(14000);
    expect(east - west).toBeLessThan(12500);
    expect(east - west).toBeGreaterThan(9500);
    for (const zz of [-4000, 12000]) expect(course.groundHeightAt(0, zz)).toBeLessThan(-15);
  });

  it('keeps hills across the long course beyond the original launch valley', () => {
    const relief = (start: number) => {
      const samples = Array.from({ length: 21 }, (_, i) => course.groundHeightAt(0, z - start - i * 200));
      return Math.max(...samples) - Math.min(...samples);
    };
    for (const start of [4000, 6000, 8000, 10000, 12000]) {
      expect(relief(start), 'relief at ' + start).toBeGreaterThan(60);
    }
  });
});

function runOnIsland(angle: number, levels: Partial<typeof DEFAULT_CAREER.levels>, objective?: number) {
  const racer = new ArcRun(
    objective ? { ...course, targets: course.targets!.filter((t) => t.id === objective) } : course,
    course.launchPad,
    { ...DEFAULT_CAREER.levels, ...levels },
    angle,
    computeLauncherPose(course.launchPad, LAUNCHER_CONFIG),
  );
  const input = { ...NEUTRAL_CONTROLS, launch: true };
  for (let i = 0; i < 12000 && racer.phase !== 'crashed'; i++) racer.step(input, 1 / 60);
  expect(racer.phase).toBe('crashed');
  return racer;
}

function distanceOnIsland(angle: number, levels: Partial<typeof DEFAULT_CAREER.levels>) {
  return runOnIsland(angle, levels).distance;
}

function referenceCareer(angle: number) {
  const opening = runOnIsland(27, {}, 41);
  expect(opening.hit?.id).toBe(41);
  const player = {
    ...DEFAULT_CAREER,
    cash: opening.hit!.reward + payout(opening.distance, DEFAULT_CAREER),
    levels: { ...DEFAULT_CAREER.levels },
  };
  const hits = [];
  for (let i = 0; i < 3; i++) {
    for (;;) {
      const { ready, next } = upgradeProgress(player);
      if (!ready || !next) break;
      player.cash -= PRICES[next][player.levels[next]]!;
      player.levels[next]++;
    }
    const run = runOnIsland(angle, player.levels, 1);
    hits.push(run.hit?.id ?? null);
    if (run.hit) break;
    player.cash += payout(run.distance, player);
  }
  return hits;
}

it('clears the scout at the default angle and reaches the tank within three tank tries without daily rewards', () => {
  expect(course.targets!.slice(0, 2).map((t) => Math.round(t.range))).toEqual([120, 250]);
  const runs = [44, 45, 46, 50, 53, 54, 55].map(referenceCareer);
  expect(runs.some((hits) => hits.slice(0, 3).includes(1))).toBe(true);
  expect(runs.some((hits) => hits[0] === null)).toBe(true);
});

it('offers the starter and upgraded distance bands on the actual island', () => {
  const starter = distanceOnIsland(20, {});
  expect(starter).toBeGreaterThan(60);
  expect(starter).toBeLessThan(160);
  expect(distanceOnIsland(20, { fuel: 1 })).toBeGreaterThan(starter);
  expect(distanceOnIsland(20, { fuel: 40, propulsion: 40, controls: 40, structure: 2 })).toBeGreaterThan(
    20000,
  );
});

it('keeps the initial climb after unlocking glide on the uphill course', () => {
  const travel = (controls: number) => distanceOnIsland(44, { fuel: 1, propulsion: 1, controls });
  expect(travel(28)).toBeGreaterThan(travel(27));
});

it('finishes even the longest held-input wing climbs on the island without cutting to results in the air', () => {
  const levels = { ...DEFAULT_CAREER.levels, controls: 40, propulsion: 40, fuel: 40, structure: 2 };
  const held = { ...NEUTRAL_CONTROLS, launch: true, pitch: 1 };
  for (const angle of [0, 20, 45, 85]) {
    const run = new ArcRun(
      course,
      course.launchPad,
      levels,
      angle,
      computeLauncherPose(course.launchPad, LAUNCHER_CONFIG),
    );
    for (let frame = 0; frame < 60 * 210 && run.phase !== 'crashed'; frame++) run.step(held, 1 / 60);
    expect(run.phase, 'start ' + angle).toBe('crashed');
    expect(run.hud().altitudeM).toBe(0);
    expect(run.damaged).toBe(false);
  }
});
