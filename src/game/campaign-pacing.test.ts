import { DEFAULT_CAREER, VEHICLES, upgradeProgress } from '@/config/career';
import { outerZone, VICTORY_HOLD_S } from '@/config/finale';
import { GAME_CONFIG } from '@/config/game';
import { SCOUT_ID, SCOUT_RUN, targetUnlocked } from '@/config/target-course';
import { createCareerStore } from './career';
import { createDefence } from './defence';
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
import { ARC } from '@/config/arc-run';
import { LAUNCHER_CONFIG } from '@/config/launcher';
import { NEUTRAL_CONTROLS } from '@/core';
import { PerspectiveCamera } from 'three/webgpu';
import { projectMarker } from '@/render/camera/course-marker';
import { ROUTE_SECONDS } from '@/render/camera/opening-route';

beforeEach(() => {
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
  vi.useFakeTimers();
  vi.setSystemTime(new Date(1970, 0, 2, 12));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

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
const launch = { ...NEUTRAL_CONTROLS, launch: true };

// This test uses a virtual gamepad and a centred HUD view, with the same five-frame
// input cadence throughout. City objectives may need earlier flights to clear obstructions.
it('flies the opening scout, tank and radar sequence with finite fuel', () => {
  const camera = new PerspectiveCamera(90, 1, 0.1, 100000);
  const levels = {
    ...DEFAULT_CAREER.levels,
    controls: 40,
    fuel: 40,
    propulsion: 40,
    structure: 2,
    radius: 40,
    warhead: 40,
    income: 40,
  };
  const defence = createDefence(world);
  const goals = world.targets ?? [];
  expect(goals).toHaveLength(30);

  const attempt = (goal: (typeof goals)[number]) => {
    defence.begin();
    const targets = [goal];
    const run = new ArcRun({ ...world, targets }, world.launchPad, levels, 38, start, false, 4);
    run.step(launch, 1 / 60);
    let controls = launch;
    for (let frame = 0; frame < 60 * 96 && run.phase !== 'crashed'; frame++) {
      if (defence.tick(1 / 60, 4)) {
        run.breach();
        break;
      }
      if (defence.target) targets[1] = defence.target;
      else targets.length = 1;
      if (frame % 5 === 0) {
        camera.position.copy(run.position);
        camera.quaternion.copy(run.orientation);
        camera.rotateY(Math.PI);
        const mark = projectMarker(camera, goal, run.ageS, run.position);
        const offset = Math.min(25, mark.distance / 200);
        const stick = (delta: number) => Math.max(-1, Math.min(1, delta / 6));
        controls = {
          ...launch,
          pitch: stick(50 - mark.y + offset),
          yaw: stick(mark.x - 50),
          throttle: 1,
        };
      }
      run.step(controls, 1 / 60);
    }
    defence.tick(6, 4, true);
    return run;
  };
  expect(goals.slice(0, 3).map((t) => t.id)).toEqual([SCOUT_ID, 1, 2]);
  for (const goal of goals.slice(0, 3)) {
    const first = attempt(goal);
    const result = first.cause === 'platform' ? attempt(goal) : first;
    expect(result.hit?.id, goal.name).toBe(goal.id);
  }
});

it('supports successive distance milestones without optional rewards or unlimited fuel', () => {
  const maxima = VEHICLES.map(({ cap, structure }, vehicle) => {
    const levels = { ...DEFAULT_CAREER.levels, fuel: cap, controls: cap, propulsion: cap, structure };
    let furthest = 0;
    for (let preset = 0; preset <= 85; preset += 5) {
      const run = new ArcRun(
        { ...world, targets: [] },
        world.launchPad,
        levels,
        preset,
        start,
        false,
        vehicle,
      );
      for (let frame = 0; frame < 60 * 210 && run.phase !== 'crashed'; frame++) run.step(launch, 1 / 60);
      furthest = Math.max(furthest, Math.round(run.distance));
    }
    return furthest;
  });
  if (process.env.CAMPAIGN_REPORT) console.log('Vehicle distance checks', maxima);
  [350, 1060, 4540, 15500, 50000].forEach((goal, i) => expect(maxima[i]).toBeGreaterThanOrEqual(goal));
});

function spend(wallet: ReturnType<typeof createCareerStore>) {
  for (;;) {
    const { next } = upgradeProgress(wallet.career.value);
    if (!(next ? wallet.buy(next) : wallet.buyVehicle())) break;
  }
}

// Use the same range and accuracy assumptions on both routes.
const workshopSeconds = 4;
const playbackSeconds = 30;
it.each([
  [0, 4],
  [8, 4],
  [0, 3],
  [8, 3],
])('times all 30 objectives with up to %i videos and %i hits per five', (limit, hits) => {
  const course = world.targets ?? [];
  expect(course).toHaveLength(30);
  const wallet = createCareerStore();
  const defence = createDefence(world);
  let distancePay = 0,
    basePay = 0;
  let seconds = 18 + ROUTE_SECONDS,
    inReach = 0,
    claims = 0,
    breaches = 0,
    attempts = 0;
  const entries: number[] = [];
  const hitSlots = hits === 4 ? [2, 3, 4, 0] : [2, 4, 0];
  for (const [index, site] of course.entries()) {
    const goal = site.id === 30 ? outerZone(site, world.groundHeightAt) : site;
    while (!wallet.completedIds.value.includes(goal.id)) {
      if (++attempts > 250) throw new Error('Stalled at ' + goal.name);
      const profile = wallet.career.value;
      const contacts: (typeof goal)[] = [];
      const run = new ArcRun(
        { ...world, targets: contacts },
        world.launchPad,
        profile.levels,
        ARC.startAngle,
        start,
        false,
        profile.vehicle,
      );
      expect(targetUnlocked(profile, goal)).toBe(true);
      if (index === course.length - 1) {
        expect(profile.vehicle).toBe(4);
        expect(profile.levels.warhead).toBe(40);
      }
      const marker = () =>
        goal.id === SCOUT_ID
          ? goal.range - Math.min(SCOUT_RUN.distance, run.ageS * SCOUT_RUN.speed)
          : goal.range;
      defence.begin();
      wallet.begin();
      for (let frame = 0; frame < 60 * 300 && run.phase !== 'crashed' && run.distance < marker(); frame++) {
        contacts.length = 0;
        if (run.phase !== 'prelaunch' && defence.tick(1 / 60, profile.vehicle)) {
          run.breach();
          breaches++;
        } else {
          if (defence.target) contacts.push(defence.target);
          run.step(launch, 1 / 60);
        }
      }
      expect(run.phase === 'crashed' || run.distance >= marker()).toBe(true);

      wallet.advance(run.distance);
      distancePay += wallet.earned.peek();
      const hit = run.distance >= marker() && hitSlots.includes(++inReach % 5);
      wallet.finish({
        targetId: hit ? goal.id : undefined,
        waveBonus: run.hit && run.hit.id < 0 ? defence.hit() : 0,
      });
      basePay += wallet.earned.peek();
      seconds += run.ageS + (hit && goal.id === 30 ? VICTORY_HOLD_S : GAME_CONFIG.distanceImpact.durationS);
      if (hit) {
        const next = course[index + 1];
        seconds += !next ? 9 : next.plot ? 5 : next.model === 'Command' ? 4.5 : 3;
      }
      if (wallet.completedIds.value.length === course.length) break;
      seconds += workshopSeconds;
      defence.tick(workshopSeconds, profile.vehicle, true);
      if (claims < limit && claims < 2 * (profile.vehicle + 1) && wallet.grantReward('upgrade')) {
        claims++;
        seconds += playbackSeconds;
      }
      spend(wallet);
      if (wallet.career.value.vehicle !== profile.vehicle) entries.push(attempts);
    }
  }
  const minutes = seconds / 60;
  if (process.env.CAMPAIGN_REPORT)
    console.log('Island', { attempts, minutes, entries, claims, breaches, distancePay, basePay });
  expect(distancePay / basePay).toBeGreaterThanOrEqual(0.9);
  expect(entries).toHaveLength(4);
  expect(wallet.completedIds.value).toHaveLength(30);
  expect(claims).toBe(limit);
  if (hits === 4) expect(Math.abs(minutes - (limit ? 30 : 40))).toBeLessThanOrEqual(2);
  else expect(minutes).toBeLessThanOrEqual(limit ? 42 : 55);
});
