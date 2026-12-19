import { DEFAULT_CAREER, VEHICLES, upgradeProgress } from '@/config/career';
import { COURSE_RANGE, finaleReady, outerZone, VICTORY_HOLD_S } from '@/config/finale';
import { GAME_CONFIG } from '@/config/game';
import { SCOUT_ID, SCOUT_RUN, targetUnlocked } from '@/config/target-course';
import { createCareerStore } from './career';
import { readFileSync } from 'node:fs';
import {
  parseHeightmapAsset,
  parseTerrainMasks,
  createDistanceWorld,
  createWorldFromHeightmap,
  type HeightmapMeta,
} from '@/sim/world';
import { computeLauncherPose } from './session';
import { baseIntegrity, NO_DAMAGE, recordBaseHit } from '@/sim/world/building-damage';
import { ArcRun } from '@/sim/arc-run';
import { ARC } from '@/config/arc-run';
import { LAUNCHER_CONFIG } from '@/config/launcher';
import { NEUTRAL_CONTROLS } from '@/core';
import { PerspectiveCamera } from 'three/webgpu';
import { projectMarker } from '@/render/camera/course-marker';
import { ROUTE_SECONDS } from '@/render/camera/opening-route';

beforeEach(() => {
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
});
afterEach(() => {
  vi.unstubAllGlobals();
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
  const goals = world.targets ?? [];
  expect(goals).toHaveLength(23);

  const attempt = (goal: (typeof goals)[number]) => {
    const run = new ArcRun({ ...world, targets: [goal] }, world.launchPad, levels, 38, start, false, 4);
    run.step(launch, 1 / 60);
    let controls = launch;
    for (let frame = 0; frame < 60 * 96 && run.phase !== 'crashed'; frame++) {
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
    return run;
  };
  expect(goals.slice(0, 3).map((t) => t.id)).toEqual([SCOUT_ID, 1, 2]);
  for (const goal of goals.slice(0, 3)) {
    const result = attempt(goal);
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
  let purchases = 0;
  for (;;) {
    if (wallet.career.value.vehicle === 4) {
      const preferred = (['fuel', 'propulsion', 'warhead'] as const).find(
        (track) => wallet.career.value.levels[track] < 40,
      );
      if (!preferred) {
        if (wallet.buyNuclear()) purchases++;
        break;
      }
      if (!wallet.buy(preferred)) break;
      purchases++;
      continue;
    }
    const { next } = upgradeProgress(wallet.career.value);
    if (!(next ? wallet.buy(next) : wallet.buyVehicle())) break;
    purchases++;
  }
  return purchases;
}

// Use the same range and accuracy assumptions on both routes.
const workshopSeconds = 4;
const playbackSeconds = 30;
it.each([0, 8])('times all 23 objectives with up to %i videos at 70% accuracy', (limit) => {
  const course = world.targets ?? [];
  expect(course).toHaveLength(23);
  const wallet = createCareerStore();
  let distancePay = 0,
    basePay = 0;
  let seconds = 14 + ROUTE_SECONDS,
    inReach = 0,
    claims = 0,
    attempts = 0;
  let damage = NO_DAMAGE;
  let purchases = 0;
  const entries: number[] = [];
  const clears: number[] = [];
  const hitSlots = [2, 3, 5, 6, 8, 9, 0];
  for (const [index, site] of course.entries()) {
    const goal = site.id === 30 ? outerZone(site, world.groundHeightAt) : site;
    while (!wallet.completedIds.value.includes(goal.id)) {
      if (++attempts > 250) throw new Error('Stalled at ' + goal.name);
      const profile = wallet.career.value;
      const run = new ArcRun(
        { ...world, targets: [], rangeLimit: COURSE_RANGE },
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
        goal.id === 42
          ? Math.hypot(goal.east, goal.north - Math.min(590, 11 * run.ageS))
          : goal.id === SCOUT_ID
            ? goal.range - Math.min(SCOUT_RUN.distance, run.ageS * SCOUT_RUN.speed)
            : goal.range;
      wallet.begin();
      let hit = false;
      let approached = false;
      for (let frame = 0; frame < 60 * 300 && run.phase !== 'crashed'; frame++) {
        if (eligible && !approached && run.distance >= marker()) {
          approached = true;
          hit = hitSlots.includes(++inReach % 10);
          if (hit) break;
        }
        run.step(launch, 1 / 60);
      }
      expect(run.phase === 'crashed' || hit).toBe(true);

      wallet.advance(run.distance);
      distancePay += wallet.earned.peek();

      if (hit && goal.id === 43) {
        damage = recordBaseHit(damage, { ...goal, radius: 100, power: 2 }, profile.levels.warhead);
      }
      const cleared = hit && (goal.id !== 43 || baseIntegrity(damage) === 0);
      wallet.finish({ targetId: cleared ? goal.id : undefined, damage });
      basePay += wallet.earned.peek();
      seconds += run.ageS + (hit && goal.id === 30 ? VICTORY_HOLD_S : GAME_CONFIG.distanceImpact.durationS);
      if (wallet.completedIds.value.includes(goal.id)) {
        clears.push(attempts);
        const next = course[index + 1];
        seconds += !next
          ? 13
          : next.id === 42
            ? 6.113
            : next.id === 30
              ? 5.761
              : next.plot
                ? 5
                : next.model === 'Command'
                  ? 4.5
                  : 3;
      }
      if (wallet.completedIds.value.length === course.length) break;
      seconds += workshopSeconds;
      if (claims < limit && claims < 2 * (profile.vehicle + 1) && wallet.grantReward('upgrade')) {
        claims++;
        seconds += playbackSeconds;
      }
      purchases += spend(wallet);
      if (wallet.career.value.vehicle !== profile.vehicle) entries.push(attempts);
    }
  }
  const gaps = clears.map((at, i) => at - (clears[i - 1] ?? 0));
  const quickMinutes = seconds / 60;
  // Allow one extra second to select and buy each paid item.
  const minutes = (seconds + purchases) / 60;
  if (process.env.CAMPAIGN_REPORT)
    console.log('Island', {
      gaps,
      attempts,
      purchases,
      quickMinutes,
      minutes,
      entries,
      claims,
      distancePay,
      basePay,
    });
  expect(Math.max(...gaps)).toBeLessThanOrEqual(limit ? 4 : 6);
  expect(clears[2]).toBeLessThanOrEqual(10);
  expect(entries[3]! - entries[2]!).toBeLessThanOrEqual(11);
  expect(Math.max(...gaps.slice(-3))).toBeLessThanOrEqual(3);
  expect(distancePay / basePay).toBeGreaterThanOrEqual(0.9);
  expect(entries).toHaveLength(4);
  expect(wallet.career.value.nuclearOwned).toBe(true);
  expect(finaleReady(wallet.career.value)).toBe(true);
  expect(wallet.completedIds.value).toHaveLength(23);
  expect(claims).toBe(limit);
  expect(minutes).toBeGreaterThanOrEqual(limit ? 20 : 26);
  expect(minutes).toBeLessThanOrEqual(limit ? 25 : 32);
});
