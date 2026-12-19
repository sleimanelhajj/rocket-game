import { COURSE_RANGE } from '@/config/finale';
import { DEFAULT_CAREER, VEHICLES } from '@/config/career';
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

function range(vehicle: number, previous: number, angle: number, upgrade = true) {
  const { cap, structure } = VEHICLES[previous]!;
  const levels = {
    ...DEFAULT_CAREER.levels,
    propulsion: cap,
    controls: cap,
    structure,
    fuel: cap + (upgrade ? vehicle - previous : 0),
  };
  const run = new ArcRun(
    { ...world, rangeLimit: COURSE_RANGE },
    world.launchPad,
    levels,
    angle,
    start,
    false,
    vehicle,
  );
  for (let tick = 0; tick < 60 * 100 && run.phase !== 'crashed'; tick++) run.step(launch, 1 / 60);
  expect(run.phase).toBe('crashed');
  return Math.floor(run.distance);
}

it.each(VEHICLES.slice(0, -1).map(({ name }, index) => ({ name, index })))(
  'gains range after replacing $name and buying one Fuel level',
  ({ index }) => {
    // Below five degrees both vehicles can hit the same rise just off the pad.
    for (let angle = 0; angle <= 85; angle++) {
      const before = range(index, index, angle);
      const next = range(index + 1, index, angle, false);
      expect(next, angle + ' degrees at purchase').toBeGreaterThanOrEqual(before);
      const after = range(index + 1, index, angle);
      expect(after, angle + ' degrees').toBeGreaterThanOrEqual(before + (angle < 5 ? 0 : 1));
      expect(after).toBeLessThanOrEqual(COURSE_RANGE);
    }
  },
  20000,
);
