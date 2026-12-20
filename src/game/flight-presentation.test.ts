// @vitest-environment jsdom
import { PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { createFlightPresentation } from './flight-presentation';
import { flightView } from '@/render/camera/flight-views';
import { sanitizeOptions } from '@/config/flight-options';
import { readFileSync } from 'node:fs';

const frame = (x: number) => ({
  position: new Vector3(x, 8, 0),
  orientation: new Quaternion(),
  velocity: new Vector3(100, 0, 0),
});

it('keeps good preferences, discards invalid ones and works with storage disabled', () => {
  expect(
    sanitizeOptions({ camera: 'profile', cockpit: true, ambient: 'yes', weather: 'storm', time: 'sunset' }),
  ).toEqual({ camera: 'profile', cockpit: true, ambient: false, weather: 'auto', time: 'sunset' });
  const view = createFlightPresentation();
  view.update({ camera: 'wide', time: 'morning' });
  expect(createFlightPresentation().options.value).toMatchObject({ camera: 'wide', time: 'morning' });
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw Error();
  });
  view.update({ ambient: true });
  expect(view.options.value.ambient).toBe(true);
  vi.restoreAllMocks();
});

it('replays the MQ-9 release between pose samples and clears it for the next flight', () => {
  const v = createFlightPresentation();
  const released = {
    approach: 0,
    defence: 'idle' as const,
    progress: 0,
    evadedProgress: 0,
    payloadReleased: true,
  };
  v.record(frame(0), 0, false);
  v.record(frame(1), 0.01, false, false, 0, undefined, undefined, 0, released);
  v.record(frame(5), 0.04, true, false, 0, undefined, undefined, 3, released);
  expect(v.count).toBe(2);
  v.startReplay();
  v.seek(0.01);
  expect(v.advance(0)?.payloadReleased).toBe(true);
  v.seek(0.035);
  expect(v.advance(0)?.payloadAgeS).toBeCloseTo(0.025);
  v.seek(0.009);
  expect(v.advance(0)?.payloadReleased).toBe(false);
  v.seek(1);
  expect(v.advance(0)?.payloadReleased).toBe(true);
  v.reset();
  v.record(frame(0), 0, false);
  v.record(frame(5), 0.05, true);
  v.startReplay();
  v.seek(0.05);
  expect(v.advance(0)?.payloadReleased).toBe(false);
});

it('chooses a steady replay when the in-game motion preference is enabled', () => {
  const view = createFlightPresentation(() => true);
  view.record(frame(0), 0, false);
  view.record(frame(1), 0.1, true);
  view.startReplay();
  expect(view.replayCamera.value).toBe('wide');
});

it('preserves endpoints on short flights, pauses and seeks independently of live poses', () => {
  const v = createFlightPresentation();
  v.startReplay();
  expect(v.replaying.value).toBe(false);
  const end = frame(20);
  end.orientation.setFromAxisAngle(new Vector3(0, 1, 0), Math.PI);
  v.record(frame(0), 0.01, false);
  v.record(end, 0.01, true);
  end.position.x = 800;
  expect(v.replayAvailable.value).toBe(true);
  v.startReplay();
  expect(v.advance(0)?.position.x).toBe(0);
  v.seek(v.duration.value / 2);
  v.togglePause();
  const snap = v.advance(1)!;
  expect(snap.position.x).toBeCloseTo(10);
  expect(snap.orientation.angleTo(new Quaternion())).toBeCloseTo(Math.PI / 2);
  v.seek(100);
  expect(v.advance(0)?.position.x).toBe(20);
  v.stopReplay();
  expect(v.advance(1)).toBeNull();
  v.startReplay();
  expect(v.advance(0)?.position.x).toBe(0);
  v.reset();
  expect(v.replayAvailable.value || v.replaying.value).toBe(false);
});

it.each([3, 6])('seeks and pauses through a %i s impact while holding the final flight pose', (seconds) => {
  const v = createFlightPresentation();
  v.record(frame(0), 0, false);
  v.record(frame(50), 0.5, false);
  v.record(frame(100), 0.5, true, false, 0, undefined, undefined, seconds);
  expect(v.count).toBe(3);
  expect(v.duration.value).toBe(1 + seconds);
  v.startReplay();
  v.seek(0.95);
  expect(v.advance(0)?.impactAgeS).toBeNull();
  v.seek(1);
  expect(v.advance(0)?.impactAgeS).toBe(0);
  expect(v.advance(0.1)?.impactAgeS).toBeCloseTo(0.1);
  v.togglePause();
  v.seek(2);
  expect(v.advance(0.1)).toMatchObject({ t: 1, position: { x: 100 }, impactAgeS: 1 });
  expect(v.cursor.value).toBe(2);
  v.seek(0.25);
  expect(v.advance(0.1)).toMatchObject({ t: 0.25, position: { x: 25 }, impactAgeS: null });
  v.seek(100);
  expect(v.advance(0)).toMatchObject({ t: 1, position: { x: 100 }, impactAgeS: seconds });
  v.togglePause();
  expect(v.advance(0)).toMatchObject({ t: 0, impactAgeS: null });
  v.reset();
  v.record(frame(0), 0, false, false, 0, undefined, undefined, seconds);
  v.record(frame(50), 0.5, true);
  v.startReplay();
  v.seek(10);
  expect(v.duration.value).toBe(0.5);
  expect(v.advance(0)).toMatchObject({ t: 0.5, impactAgeS: null });
});

it('copies approach and defence cues and interpolates only within a defence phase', () => {
  const v = createFlightPresentation();
  v.record(frame(0), 0, false);
  const cues = { approach: 0.25, defence: 'incoming' as const, progress: 0.2, evadedProgress: 0 };
  v.record(frame(10), 1, false, false, 0, undefined, undefined, 0, cues);
  cues.approach = 0.75;
  cues.progress = 0.8;
  v.record(frame(20), 1, false, false, 0, undefined, undefined, 0, cues);
  const evaded = { ...cues, defence: 'evaded' as const, progress: 1 };
  v.record(frame(30), 1, false, false, 0, undefined, undefined, 0, evaded);
  evaded.evadedProgress = 1;
  v.record(frame(36), 0.6, true, false, 0, undefined, undefined, 3, evaded);
  v.startReplay();
  expect(v.advance(0)).toMatchObject({ approach: 0, defence: 'idle', progress: 0, evadedProgress: 0 });
  v.seek(1.5);
  expect(v.advance(0)).toMatchObject({ approach: 0.5, defence: 'incoming', progress: 0.5 });
  v.seek(3.3);
  expect(v.advance(0)?.evadedProgress).toBeCloseTo(0.5);
  v.seek(4);
  expect(v.advance(0)).toMatchObject(evaded);
  v.seek(2.99);
  expect(v.advance(0)).toMatchObject(cues);
});

it('marks only normal forward replay updates as continuous', () => {
  const v = createFlightPresentation();
  v.record(frame(0), 0, false);
  v.record(frame(10), 1, true, false, 0, undefined, undefined, 3);
  v.startReplay();
  const moving = () => v.advance(0.05)?.continuous;
  expect(moving()).toBe(false);
  expect(moving()).toBe(true);
  expect(v.advance(0)?.continuous).toBe(false);
  v.seek(0.99);
  expect(moving()).toBe(false);
  expect(moving()).toBe(true);
  v.togglePause();
  expect(moving()).toBe(false);
  v.seek(0.25);
  expect(moving()).toBe(false);
  v.togglePause();
  expect(moving()).toBe(true);
  v.startReplay();
  expect(moving()).toBe(false);
  v.seek(4);
  expect(moving()).toBe(false);
  expect(moving()).toBe(false);
  v.togglePause();
  expect(moving()).toBe(false);
});

it('records independent cosmetic poses and interpolates them when scrubbing', () => {
  const v = createFlightPresentation();
  const controls = { pitch: 0, yaw: 0.4, roll: 0 };
  v.record(frame(0), 0, false, false, 0, undefined, controls);
  controls.pitch = 1;
  v.record(frame(100), 1, true, false, 0.7, undefined, controls);
  controls.pitch = 0;
  v.startReplay();
  v.seek(0.5);
  expect(v.advance(0)?.steering).toEqual({ pitch: 0.5, yaw: 0.4, roll: 0 });
});

it('bounds long recordings and holds the final frame until exit', () => {
  const v = createFlightPresentation();
  for (let i = 0; i <= 30000; i++) v.record(frame(i), 0.1, i === 30000);
  expect(v.count).toBeLessThanOrEqual(4096);
  v.startReplay();
  expect(v.advance(0)?.position.x).toBe(0);
  v.seek(v.duration.value - 0.01);
  expect(v.advance(0.1)?.position.x).toBe(30000);
  expect(v.paused.value).toBe(true);
});

it('keeps the alternate camera above terrain, looking at the subject even in vertical flight', () => {
  const camera = new PerspectiveCamera();
  const pose = frame(0);
  pose.orientation.setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2);
  const angles = new Set<string>();
  for (const mode of ['chase', 'profile', 'wide', 'orbit'] as const) {
    flightView(camera, pose, mode, 23, () => 14);
    expect(camera.position.y).toBeGreaterThan(14);
    expect(
      camera.getWorldDirection(new Vector3()).dot(pose.position.clone().sub(camera.position).normalize()),
    ).toBeCloseTo(1);
    angles.add(camera.position.toArray().join(','));
  }
  expect(angles.size).toBe(4);
});

it('shows startup status even before the game bundle runs', () => {
  const doc = new DOMParser().parseFromString(readFileSync('index.html', 'utf8'), 'text/html');
  expect(doc.querySelector('#loading [role=status]')?.textContent).toMatch(/Loading/);
});
