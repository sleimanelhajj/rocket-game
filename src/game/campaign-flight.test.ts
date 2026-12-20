// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { Quaternion, Vector3 } from 'three';
import { ArcRun } from '@/sim/arc-run';
import { DEFAULT_CAREER } from '@/config/career';
import { NEUTRAL_CONTROLS as neutral } from '@/core';
import { createUiStateStore } from './stores';
import { createArcSession } from './arc-session';
import { TARGETS } from '@/config/target-course';
const pad = { x: 0, z: 0, heightM: 0 };
const world = { launchPad: pad, seaLevel: -1, halfExtent: 100000, groundHeightAt: () => 0 };
const levels = { ...DEFAULT_CAREER.levels, controls: 40, structure: 2, propulsion: 40, fuel: 40 };
function fly(yaw: number, pitch: number) {
  const r = new ArcRun(world, pad, levels, 30, {
    position: new Vector3(0, 2500, 0),
    orientation: new Quaternion(),
  });
  r.step({ ...neutral, launch: true }, 1 / 60);
  for (let i = 0; i < 240; i++) r.step(neutral, 1 / 60);
  for (let i = 0; i < 42; i++) r.step({ ...neutral, throttle: 0, pitch, yaw }, 1 / 60);
  return r;
}
it('retains steering and useful forward motion after a power cut', () => {
  const a = fly(0, 0);
  expect(fly(1, 0).velocity.distanceTo(a.velocity)).toBeGreaterThan(15);
  expect(fly(0, 1).velocity.distanceTo(a.velocity)).toBeGreaterThan(15);
  for (let i = 0; i < 18 * 60; i++) a.step({ ...neutral, throttle: 0 }, 1 / 60);
  expect(a.velocity.z).toBeGreaterThan(80);
});
it('renders a metric fleet with separated components', () => {
  const bytes = readFileSync('public/assets/models/campaign-fleet.glb');
  const g = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString());
  const names = g.nodes.map((n: { name: string }) => n.name);
  for (const id of [
    'Grad',
    'Tomahawk',
    'Khorramshahr',
    'Sejjil',
    'Sarmat',
    'WingL',
    'WingR',
    'booster',
    'StageS',
    'StageR1',
    'StageR2',
    'Apache',
    'Falcon',
  ])
    expect(names).toContain(id);
  expect(bytes.length).toBeLessThan(3000000);
});
it('keeps the stationary objective selected without attackers in the workshop', () => {
  localStorage.clear();
  const ui = createUiStateStore();
  const s = createArcSession(
    {
      ...world,
      targets: TARGETS.slice(0, 3).map((t) => ({ ...t, x: t.east, y: 0, z: -t.north, range: t.north })),
    },
    ui,
  );
  ui.openGarage();

  expect('attacker' in s).toBe(false);
  ui.play();
  expect(s.view.targets).toHaveLength(1);
  s.view.launch();
  for (let i = 0; i < 1200; i++) {
    s.step(neutral, 1 / 60);
    s.presentationDelta(1 / 60, true);
  }
  expect(ui.screen.value).toBe('crashed');
  expect(s.shopOffset(false)).not.toBeNull();
  expect('attacker' in s).toBe(false);
  expect('incoming' in s.view).toBe(false);
  s.dispose();
});
it('enables mouse steering on clean install', async () =>
  expect((await import('@/config/settings-defaults')).DEFAULT_SETTINGS.mouseEnabled).toBe(true));
it('contains an original cinematic broadcast', () =>
  expect(readFileSync('public/assets/intro.webm').readUInt32BE(0)).toBe(0x1a45dfa3));

it('keeps neutral launches level across the fins as the pad camera moves behind', async () => {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const { PerspectiveCamera } = await import('three');
  const { createFleet, names } = await import('@/render/missile/fleet');
  const { DistanceCamera } = await import('@/render/camera/distance-camera');
  const { LAUNCHER_CONFIG } = await import('@/config/launcher');
  const { computeLauncherPose } = await import('./session/launcher-pose');
  const bytes = readFileSync('public/assets/models/campaign-fleet.glb');
  const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
  const view = createFleet(scene);
  const start = computeLauncherPose(pad, LAUNCHER_CONFIG);
  for (const [vehicle, name] of names.entries()) {
    const camera = new PerspectiveCamera(50, 16 / 9);
    const rig = new DistanceCamera(camera, world.groundHeightAt);
    const run = new ArcRun(world, pad, levels, 27, start, false, vehicle);
    run.step({ ...neutral, launch: true }, 1 / 60);
    for (let tick = 0; tick <= 90; tick++) {
      if (tick) run.step(neutral, 1 / 60);
      const snapshot = run.snapshot(1);
      rig.update(start, snapshot, run.ageS, 1 / 60);
      if (tick % 30) continue;
      view.update({
        vehicle,
        snapshot,
        steering: run.steering,
        throttle: 1,
        engineOn: true,
        visible: true,
        timeS: run.ageS,
      });
      expect(run.steering).toEqual({ pitch: 0, yaw: 0, roll: 0 });
      const lateral = new Vector3(1, 0, 0).applyQuaternion(view.object.quaternion);
      expect(lateral.y).toBeCloseTo(0, 10);
      for (let i = 0; i < 4; i++) {
        const fin = view.object.getObjectByName(name + 'Fin' + i);
        if (fin) expect(fin.quaternion.angleTo(new Quaternion())).toBe(0);
      }
      camera.updateMatrixWorld();
      const pivot = view.object.getObjectByName(name + 'Fin0') ?? view.object.getObjectByName(name)!;
      const centre = pivot.getWorldPosition(new Vector3());
      const screen = lateral.add(centre).project(camera).sub(centre.project(camera));
      const apparentTilt = Math.atan2(Math.abs(screen.y), Math.abs(screen.x) * camera.aspect);
      if (tick === 0) expect(apparentTilt).toBeGreaterThan(0);
      if (tick === 90) expect(apparentTilt).toBeCloseTo(0, 8);
    }
  }
  view.dispose();
});

it('plays the actual Blender export at metric scale and rewinds each stage', async () => {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const { Box3 } = await import('three/webgpu');
  const { createFleet, names, lengths } = await import('@/render/missile/fleet');
  const bytes = readFileSync('public/assets/models/campaign-fleet.glb');
  const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
  const view = createFleet(scene);
  const run = new ArcRun(world, pad, levels, 30, { position: new Vector3(), orientation: new Quaternion() });
  const show = (vehicle: number, ageS: number) =>
    view.update({
      vehicle,
      snapshot: { ...run.snapshot(0), ageS },
      throttle: 1,
      engineOn: true,
      visible: true,
      timeS: ageS,
      replay: true,
    });
  for (const [vehicle, name] of names.entries()) {
    const size = new Box3().setFromObject(scene.getObjectByName(name)!, true).getSize(new Vector3());
    expect(Math.abs(size.z - lengths[vehicle]!), name).toBeLessThan(0.07);
    if (vehicle === 1) expect(size.x).toBeCloseTo(2.6, 1);
    for (const part of [[], ['booster'], [], ['StageS'], ['StageR1', 'StageR2']][vehicle]!) {
      show(vehicle, 11);
      expect(view.object.getObjectByName(part)?.visible).toBe(false);
      show(vehicle, 0);
      expect(view.object.getObjectByName(part)?.visible).toBe(true);
    }
  }
  const flame = view.object.getObjectByName('exhaust_flame')!;
  for (const [vehicle, time, boost] of [
    [3, 4, 2],
    [4, 3, 2.5],
    [4, 5, 2],
  ] as const) {
    show(vehicle, 11);
    const cruise = flame.scale.z;
    show(vehicle, time);
    expect(flame.scale.z).toBeCloseTo(cruise * boost);
  }
  expect(view.object.getObjectByName('StageR2')?.visible).toBe(true);
  expect(view.debris.children).toHaveLength(0);
  view.dispose();
});

it('waits for both the broadcast and the first three pad frames before accepting a launch', async () => {
  const { waitForPad } = await import('./intro');
  const frames: Array<() => void> = [];
  let finish!: () => void;
  const film = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const unlock = vi.fn();
  const pending = waitForPad(film, (next) => frames.push(next)).then(unlock);
  for (let i = 0; i < 3; i++) frames.shift()!();
  await Promise.resolve();
  expect(unlock).not.toHaveBeenCalled();
  finish();
  await pending;
  expect(unlock).toHaveBeenCalledOnce();
  const skipped = waitForPad(undefined, (next) => frames.push(next)).then(unlock);
  for (let i = 0; i < 2; i++) frames.shift()!();
  await Promise.resolve();
  expect(unlock).toHaveBeenCalledOnce();
  frames.shift()!();
  await skipped;
  expect(unlock).toHaveBeenCalledTimes(2);
});

it('places the clickable intro above both fixed app and loader, then removes it on skip', async () => {
  const { briefing } = await import('./intro');
  const { signal } = await import('@preact/signals');
  const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  const root = document.createElement('div');
  document.body.append(root);
  try {
    const done = briefing(root, signal(false), 1);
    const film = document.querySelector('video')!;
    expect(film.parentElement?.parentElement).toBe(document.body);
    document.querySelectorAll('button').forEach((b) => {
      if (b.textContent?.includes('Skip')) b.click();
    });
    await done;
    expect(film.isConnected).toBe(false);
  } finally {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    root.remove();
    play.mockRestore();
    pause.mockRestore();
  }
});

it('offers Play during preparation while keeping flight controls locked until ready', async () => {
  const { canShowGame } = await import('./intro');
  expect(canShowGame(false, false, 'garage')).toBe(true);
  expect(canShowGame(false, false, 'flight')).toBe(false);
  expect(canShowGame(true, false, 'menu')).toBe(true);
  expect(canShowGame(true, false, 'flight')).toBe(false);
  expect(canShowGame(true, false, 'garage')).toBe(false);
  expect(canShowGame(false, true, 'flight')).toBe(true);
});

it('starts a new narrated story for previous saves, keeps the film playing after 15s and respects mute', async () => {
  const { briefing, needsBriefing } = await import('./intro');
  const { signal } = await import('@preact/signals');
  localStorage.clear();
  localStorage.setItem('missile-launcher:career:v1', '{}');
  localStorage.setItem('missile-launcher:broadcast:v5', '1');
  expect(needsBriefing()).toBe(true);
  vi.useFakeTimers();
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  try {
    const mute = signal(false);
    const done = briefing(document.body, mute, 0.7);
    const film = document.querySelector('video')!;
    expect(film.muted).toBe(false);
    expect(film.volume).toBeCloseTo(0.7);
    mute.value = true;
    expect(film.muted).toBe(true);
    mute.value = false;
    expect(film.muted).toBe(false);
    vi.advanceTimersByTime(16000);
    expect(film.isConnected).toBe(true);
    film.dispatchEvent(new Event('ended'));
    await done;
    expect(needsBriefing()).toBe(false);
  } finally {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    vi.useRealTimers();
    vi.restoreAllMocks();
    localStorage.clear();
  }
});
it('ships a narrated story with 14 seconds of picture and sound', () => {
  const data = readFileSync('public/assets/intro.webm');
  const d = data.indexOf(Buffer.from([0x44, 0x89, 0x88]));
  expect(d).toBeGreaterThan(0);
  expect(data.readDoubleBE(d + 3)).toBeGreaterThanOrEqual(14000);
  expect(data.readDoubleBE(d + 3)).toBeLessThan(14042);
  expect(data.includes(Buffer.from('V_VP9'))).toBe(true);
  expect(data.includes(Buffer.from('A_OPUS'))).toBe(true);
});

it.each([42, 30])(
  'mutes both tracks on autoplay retry for briefing %i until sound is restored',
  async (id) => {
    const { briefing } = await import('./intro');
    const { signal } = await import('@preact/signals');
    const play = vi
      .spyOn(HTMLMediaElement.prototype, 'play')
      .mockRejectedValueOnce(new DOMException('Autoplay blocked', 'NotAllowedError'))
      .mockResolvedValue(undefined);
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    try {
      const mute = signal(false);
      const target = { ...TARGETS.find((t) => t.id === id)!, x: 0, y: 0, z: 0, range: 1 };
      const finished = briefing(document.body, mute, 0.5, target);
      const film = document.querySelector('video')!;
      await Promise.resolve();
      expect(play).toHaveBeenCalledTimes(2);
      film.dispatchEvent(new Event('playing'));
      const radio = play.mock.instances[2] as unknown as HTMLAudioElement;
      const sound = Array.from(document.querySelectorAll('button')).find(
        (b) => b.textContent === 'Sound off',
      )!;
      expect([film.muted, radio.muted]).toEqual([true, true]);
      mute.value = true;
      expect(sound.hidden).toBe(true);
      mute.value = false;
      expect([film.muted, radio.muted]).toEqual([true, true]);
      sound.click();
      expect(sound.textContent).toBe('Sound on');
      expect([film.muted, radio.muted]).toEqual([false, false]);
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      await finished;
    } finally {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      vi.restoreAllMocks();
    }
  },
);

it.each([
  [42, 'column-order'],
  [30, 'base-fallen'],
] as const)('keeps Voss on air after short briefing %i and honors mute', async (id, call) => {
  const { briefing } = await import('./intro');
  const { signal } = await import('@preact/signals');
  const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  try {
    const mute = signal(false);
    const target = { ...TARGETS.find((t) => t.id === id)!, x: 0, y: 0, z: 0, range: 1 };
    const finished = briefing(document.body, mute, 0.5, target);
    const film = document.querySelector('video')!;
    film.dispatchEvent(new Event('playing'));
    const radio = play.mock.instances[1] as unknown as HTMLAudioElement;
    expect(radio.src).toContain(call + '.mp3');
    expect(radio.volume).toBeCloseTo(0.5);
    mute.value = true;
    expect(radio.muted).toBe(true);
    Object.defineProperty(radio, 'paused', { value: false });
    Object.defineProperty(film, 'duration', { value: 3 });
    // Seeking into an ended clip clears its ended flag and produces another timeupdate.
    Object.defineProperty(film, 'ended', { get: () => film.currentTime === 3 });
    film.currentTime = 3;
    film.dispatchEvent(new Event('ended'));
    expect(film.isConnected).toBe(true);
    expect(film.currentTime).toBeCloseTo(2.7);
    film.dispatchEvent(new Event('timeupdate'));
    expect(play).toHaveBeenCalledTimes(2);
    radio.dispatchEvent(new Event('ended'));
    await finished;
    expect(film.isConnected).toBe(false);
  } finally {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    vi.restoreAllMocks();
  }
});
