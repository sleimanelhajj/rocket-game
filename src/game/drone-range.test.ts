import { COURSE_RANGE } from '@/config/finale';
import { DEFAULT_CAREER, DRONES } from '@/config/career';
import { readFileSync } from 'node:fs';
import {
  parseHeightmapAsset,
  parseTerrainMasks,
  createDistanceWorld,
  createWorldFromHeightmap,
  type HeightmapMeta,
} from '@/sim/world';
import { computeLauncherPose } from './session';
import { ArcRun } from '@/sim/arc-run';
import { LAUNCHER_CONFIG } from '@/config/launcher';
import { NEUTRAL_CONTROLS } from '@/core';

const read = (file: string) => readFileSync('public/assets/terrain/' + file);
const bytes = (file: string) => new Uint8Array(read(file)).buffer;
const meta = JSON.parse(read('island-01.json').toString()) as HeightmapMeta;
const grid = parseHeightmapAsset(meta, bytes('island-01.u16'));
const world = createDistanceWorld(
  createWorldFromHeightmap(
    meta,
    grid,
    parseTerrainMasks(meta.masks!, grid.verticesPerSide, bytes(meta.masks!.file)),
  ),
);
const start = computeLauncherPose(world.launchPad, LAUNCHER_CONFIG);
const launch = { ...NEUTRAL_CONTROLS, launch: true, throttle: 1 };

it.each(DRONES.map(({ name, cap, structure }, index) => ({ name, cap, structure, index })))(
  'preserves Island 01 reach for $name without staging',
  ({ cap, structure, index }) => {
    const levels = { ...DEFAULT_CAREER.levels, propulsion: cap, controls: cap, fuel: cap, structure };
    const runs = [false, true].map((drone) => {
      const run = new ArcRun(
        { ...world, rangeLimit: COURSE_RANGE },
        world.launchPad,
        levels,
        27,
        start,
        false,
        drone ? index : Math.min(4, index),
        drone,
      );
      for (let tick = 0; tick < 60 * 150 && run.phase !== 'crashed'; tick++) run.step(launch, 1 / 60);
      expect(run.phase).toBe('crashed');
      return run;
    });
    const original = runs[0]!;
    const drone = runs[1]!;
    expect(Math.abs(drone.distance - original.distance)).toBeLessThan(original.distance * 0.02);
    expect(drone.ageS).toBeGreaterThan(original.ageS);
    if (index === 5) expect(drone.distance).toBe(COURSE_RANGE);
  },
);

it('gives the starter quad room to reach 120 m and increase range with each purchase', () => {
  let previous = 120;
  for (const level of [0, 1, 2, 3]) {
    const levels = { ...DEFAULT_CAREER.levels, propulsion: level, controls: level, fuel: level };
    const run = new ArcRun(
      { ...world, rangeLimit: COURSE_RANGE },
      world.launchPad,
      levels,
      27,
      start,
      false,
      0,
      true,
    );
    for (let tick = 0; tick < 60 * 60 && run.phase !== 'crashed'; tick++) run.step(launch, 1 / 60);
    expect(run.phase).toBe('crashed');
    expect(run.distance).toBeGreaterThan(previous);
    previous = run.distance;
  }
});
