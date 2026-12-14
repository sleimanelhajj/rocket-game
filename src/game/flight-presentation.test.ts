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
