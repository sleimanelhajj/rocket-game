import { DEFAULT_CAREER, VEHICLES, upgradeProgress } from '@/config/career';
import { COURSE_RANGE, finaleReady, outerZone, VICTORY_HOLD_S } from '@/config/finale';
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
  expect(goals).toHaveLength(20);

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

it('can finish the finale from the default pad with finite fuel and ordinary player input', () => {
  const base = world.targets!.at(-1)!;
  const levels = {
    ...DEFAULT_CAREER.levels,
    fuel: 40,
    controls: 40,
    propulsion: 40,
    structure: 2,
    warhead: 40,
    radius: 40,
  };
  const finale = { base, zone: outerZone(base, world.groundHeightAt), active: true, armed: true };
  for (const press of [368, 374, 380]) {
    const run = new ArcRun(
      { ...world, targets: [], finale, nuclear: true, rangeLimit: COURSE_RANGE },
      world.launchPad,
      levels,
      ARC.startAngle,
      start,
      false,
      4,
    );
    for (let frame = 0; frame < 1500 && run.phase !== 'crashed'; frame++)
      run.step(frame >= press ? { ...launch, pitch: -1 } : launch, 1 / 60);
    expect(run.wonFinale).toBe(true);
    expect(run.hit?.id).toBe(base.id);
  }
});

it('supports successive distance milestones without optional rewards or unlimited fuel', () => {
  const maxima = VEHICLES.map(({ cap, structure }, vehicle) => {
    const levels = { ...DEFAULT_CAREER.levels, fuel: cap, controls: cap, propulsion: cap, structure };
    let furthest = 0;
    let burnout = 0;
    for (let preset = 0; preset <= 85; preset += 5) {
      const run = new ArcRun(
        { ...world, targets: [], rangeLimit: COURSE_RANGE },
        world.launchPad,
        levels,
        preset,
        start,
        false,
        vehicle,
      );
      for (let frame = 0; frame < 60 * 210 && run.phase !== 'crashed'; frame++) {
        run.step(launch, 1 / 60);
        if (run.fuelFraction > 0) burnout = Math.max(burnout, run.distance);
      }
      if (run.distance === COURSE_RANGE) {
        expect(run.fuelFraction).toBe(0);
        expect(run.ageS).toBeGreaterThan(10.5);
      }
      furthest = Math.max(furthest, Math.round(run.distance));
    }
    expect(burnout).toBeLessThan(COURSE_RANGE);
    if (vehicle === 4) {
      expect(burnout).toBeGreaterThan(10500);
      expect(burnout).toBeLessThan(11500);
    } else expect(furthest).toBeLessThan(10500);
    if (process.env.CAMPAIGN_REPORT) console.log('Vehicle distance', vehicle, burnout);
    return furthest;
  });
  if (process.env.CAMPAIGN_REPORT) console.log('Vehicle distance checks', maxima);
  [350, 1060, 3000, 7000, 12000].forEach((goal, i) => expect(maxima[i]).toBeGreaterThanOrEqual(goal));
});

function spend(wallet: ReturnType<typeof createCareerStore>) {
  for (;;) {
    if (wallet.career.value.vehicle === 4) {
      const required = (['fuel', 'propulsion', 'warhead'] as const).find(
        (track) => wallet.career.value.levels[track] < 40,
      );
      if (!required) {
        wallet.buyNuclear();
        break;
      }
      if (!wallet.buy(required)) break;
      continue;
    }
    const { next } = upgradeProgress(wallet.career.value);
    if (!(next ? wallet.buy(next) : wallet.buyVehicle())) break;
  }
}

// Use the same range and accuracy assumptions on both routes.
const workshopSeconds = 4;
const playbackSeconds = 30;
it.each([0, 8])('times all 20 objectives with up to %i videos at 70% accuracy', (limit) => {
  const course = world.targets ?? [];
  expect(course).toHaveLength(20);
  const wallet = createCareerStore();
  const defence = createDefence(world);
  let distancePay = 0,
    basePay = 0;
  let seconds = 14 + ROUTE_SECONDS,
    inReach = 0,
    claims = 0,
    breaches = 0,
    attempts = 0;
  const entries: number[] = [];
  const clears: number[] = [];
  const hitSlots = [2, 3, 5, 6, 8, 9, 0];
  for (const [index, site] of course.entries()) {
    const goal = site.id === 30 ? outerZone(site, world.groundHeightAt) : site;
    while (!wallet.completedIds.value.includes(goal.id)) {
      if (++attempts > 250) throw new Error('Stalled at ' + goal.name);
      const profile = wallet.career.value;
      const contacts: (typeof goal)[] = [];
      const run = new ArcRun(
        { ...world, targets: contacts, rangeLimit: COURSE_RANGE },
        world.launchPad,
        profile.levels,
        ARC.startAngle,
        start,
        false,
        profile.vehicle,
      );
      const eligible =
        targetUnlocked(profile, goal) && (goal.id !== 30 || (profile.nuclearOwned && finaleReady(profile)));
      const marker = () =>
        goal.id === SCOUT_ID
          ? goal.range - Math.min(SCOUT_RUN.distance, run.ageS * SCOUT_RUN.speed)
          : goal.range;
      defence.begin();
      wallet.begin();
      let hit = false;
      let approached = false;
      for (let frame = 0; frame < 60 * 300 && run.phase !== 'crashed'; frame++) {
        if (eligible && !approached && run.distance >= marker()) {
          approached = true;
          hit = hitSlots.includes(++inReach % 10);
          if (hit) break;
        }
        contacts.length = 0;
        if (run.phase !== 'prelaunch' && defence.tick(1 / 60, profile.vehicle)) {
          run.breach();
          breaches++;
        } else {
          if (defence.target) contacts.push(defence.target);
          run.step(launch, 1 / 60);
        }
      }
      expect(run.phase === 'crashed' || hit).toBe(true);

      wallet.advance(run.distance);
      distancePay += wallet.earned.peek();

      wallet.finish({
        targetId: hit ? goal.id : undefined,
        waveBonus: run.hit && run.hit.id < 0 ? defence.hit() : 0,
      });
      basePay += wallet.earned.peek();
      seconds += run.ageS + (hit && goal.id === 30 ? VICTORY_HOLD_S : GAME_CONFIG.distanceImpact.durationS);
      if (hit) {
        clears.push(attempts);
        const next = course[index + 1];
        seconds += !next ? 13 : next.plot ? 5 : next.model === 'Command' ? 4.5 : 3;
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
  const gaps = clears.map((at, i) => at - (clears[i - 1] ?? 0));
  const minutes = seconds / 60;
  if (process.env.CAMPAIGN_REPORT)
    console.log('Island', { gaps, attempts, minutes, entries, claims, breaches, distancePay, basePay });
  expect(gaps[2]).toBeLessThanOrEqual(3);
  expect(Math.max(...gaps)).toBeLessThanOrEqual(limit ? 4 : 6);
  expect(attempts - clears[12]!).toBeGreaterThanOrEqual(limit ? 14 : 18);
  expect(distancePay / basePay).toBeGreaterThanOrEqual(0.9);
  expect(entries).toHaveLength(4);
  expect(wallet.career.value.nuclearOwned).toBe(true);
  expect(finaleReady(wallet.career.value)).toBe(true);
  expect(wallet.completedIds.value).toHaveLength(20);
  expect(claims).toBe(limit);
  expect(minutes).toBeGreaterThanOrEqual(limit ? 20 : 28);
  expect(minutes).toBeLessThanOrEqual(limit ? 25 : 32);
});
