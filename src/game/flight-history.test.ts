// @vitest-environment jsdom
import { Quaternion, Vector3 } from 'three';
import { ArcRun } from '@/sim/arc-run';
import { DEFAULT_CAREER } from '@/config/career';
import { NEUTRAL_CONTROLS } from '@/core';
import { createFlightHistory } from './flight-history';

const KEY = 'missile-launcher:ghost:v1';
beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

it('observes a complete fixed-step run without writing to its shared render snapshot', () => {
  const world = { groundHeightAt: () => 23, seaLevel: -1, halfExtent: 100000 };
  const pad = { x: 0, z: 0, heightM: 23 };
  const pose = { position: new Vector3(0, 27, 0), orientation: new Quaternion() };
  const run = new ArcRun(world, pad, DEFAULT_CAREER.levels, 20, pose);
  const history = createFlightHistory(0);
  history.begin(0, false);
  const hud = vi.spyOn(run, 'hud');
  let peakSpeedMps = 0;
  let peakAltitudeM = 0;
  let peakDistanceM = 0;
  for (let i = 0; i < 1200 && run.phase !== 'crashed'; i++) {
    run.step({ ...NEUTRAL_CONTROLS, launch: true }, 1 / 60);
    peakSpeedMps = Math.max(peakSpeedMps, run.velocity.length());
    peakAltitudeM = Math.max(peakAltitudeM, run.position.y - pad.heightM);
    peakDistanceM = Math.max(peakDistanceM, run.distance);
    const frame = run.snapshot(0.5);
    const time = frame.ageS;
    const interpolated = frame.position.clone();
    history.record(run);
    expect(frame.ageS).toBe(time);
    expect(frame.position).toEqual(interpolated);
  }
  const report = history.view.report.value;
  expect(run.phase).toBe('crashed');
  expect(hud).not.toHaveBeenCalled();
  expect(run.altitudeM).toBe(0);
  expect(run.hud().altitudeM).toBe(run.altitudeM);
  expect(report).toEqual({ peakSpeedMps, peakAltitudeM, peakDistanceM });
  expect(history.view.hasGhost.value).toBe(true);
  history.begin(Math.floor(peakDistanceM), false);
  expect(history.ghost).toHaveLength(Math.ceil(run.ageS * 10 - 1e-8) + 1);
});

function step(tick: number, distance = tick, phase: ArcRun['phase'] = 'cruise') {
  const ageS = tick / 60;
  const position = new Vector3(distance, 5, 0);
  const orientation = new Quaternion();
  const velocity = new Vector3(0, 0, tick);
  return {
    phase,
    ageS,
    distance,
    position,
    visualOrientation: orientation,
    velocity,
    altitudeM: phase === 'crashed' ? 0 : 5,
  };
}

function finish(history: ReturnType<typeof createFlightHistory>, distance: number) {
  history.record(step(0));
  history.record(step(6, distance));
  history.record(step(9, distance, 'crashed'));
}

it('reports only peaks across every tick, including backtracking between replay frames', () => {
  const history = createFlightHistory(0);
  history.begin(0, false);
  history.record(step(0, 0, 'prelaunch'));
  history.record(step(0));
  const peak = step(2, 11.9);
  peak.velocity.z = 100;
  peak.altitudeM = 47;
  history.record(peak);
  history.record(step(6, 8));
  history.record(step(7, 6, 'crashed'));
  history.record(step(9, 18, 'crashed'));
  const report = history.view.report.value;
  expect(report).toEqual({ peakSpeedMps: 100, peakAltitudeM: 47, peakDistanceM: 11.9 });
  expect(history.ghost).toBeNull();
  history.begin(11, false);
  expect(history.view.report.value).toBeNull();
  expect(history.ghost?.map(([t]) => t)).toEqual([0, 0.1, 0.117]);
  expect(history.ghost?.at(-1)?.[1]).toBe(6);
});

it('collects only maxima in practice without reading pose data or writing a replay', () => {
  const history = createFlightHistory(0);
  history.begin(0, true);
  const frame = step(0);
  const pose = vi.fn(() => new Quaternion());
  Object.defineProperty(frame, 'visualOrientation', { get: pose });
  history.record(frame);
  history.record(step(6, 18, 'crashed'));
  expect(pose).not.toHaveBeenCalled();
  expect(history.view.report.value).toEqual({ peakSpeedMps: 6, peakAltitudeM: 5, peakDistanceM: 18 });
  expect(history.view.hasGhost.value).toBe(false);
  expect(localStorage.getItem(KEY)).toBeNull();
});

it('persists only a qualifying career run and allows a legacy best to acquire a matching replay', () => {
  const history = createFlightHistory(100);
  history.begin(100, false);
  finish(history, 78);
  expect(localStorage.getItem(KEY)).toBeNull();
  history.begin(100, false);
  finish(history, 100);
  const first = localStorage.getItem(KEY);
  expect(first).toBeTruthy();
  const restored = createFlightHistory(100);
  expect(restored.view.hasGhost.value).toBe(true);
  restored.begin(100, true);
  expect(restored.ghost).toHaveLength(3);
  finish(restored, 200);
  expect(restored.view.report.value?.peakDistanceM).toBe(200);
  restored.begin(100, false);
  finish(restored, 100.95);
  expect(localStorage.getItem(KEY)).toBe(first);
  restored.begin(100, false);
  restored.record(step(0));
  restored.record(step(3, 123));
  restored.close();
  expect(createFlightHistory(123).view.hasGhost.value).toBe(true);
  expect(createFlightHistory(100).view.hasGhost.value).toBe(false);
});

it('retains the visibility setting without losing recordings', () => {
  const history = createFlightHistory(0);
  history.view.setGhostEnabled(false);
  history.begin(0, false);
  finish(history, 40);
  const restored = createFlightHistory(40);
  restored.begin(40, true);
  expect(restored.view.ghostEnabled.value).toBe(false);
  expect(restored.ghost).toBeNull();
  restored.view.setGhostEnabled(true);
  expect(restored.ghost).toHaveLength(3);
});

it('limits memory over long flights and preserves both endpoints on resampling', () => {
  const history = createFlightHistory(0);
  history.begin(0, false);
  for (let i = 0; i < 30000; i++) history.record(step(i));
  history.record(step(30000, 30000, 'crashed'));
  expect(history.view.report.value).toEqual({ peakSpeedMps: 30000, peakAltitudeM: 5, peakDistanceM: 30000 });
  const restored = createFlightHistory(30000);
  restored.begin(30000, false);
  const track = restored.ghost ?? [];
  expect(track.length).toBeLessThanOrEqual(2048);
  expect(track[0]?.[0]).toBe(0);
  expect(track.at(-1)?.[0]).toBe(500);
  expect(track.every(([t], i) => i === 0 || t > (track[i - 1]?.[0] ?? Infinity))).toBe(true);
});

it('rejects malformed, stale, oversized and degenerate keyframes', () => {
  const atPad = [0, 0, 5, 0, 0, 0, 0, 1];
  const atEnd = [1, 8, 0, 0, 0, 0, 0, 1];
  for (const track of [
    null,
    [],
    [atPad],
    [atPad, atPad],
    [atPad, atEnd, atPad],
    [atPad, [1, 2]],
    [atPad, [1, 1, 2, 3, 0, 0, 0, 0]],
    [atPad, [1, null, 2, 3, 0, 0, 0, 1]],
    Array.from({ length: 2049 }, (_, i) => [i, 0, 5, 0, 0, 0, 0, 1]),
  ]) {
    localStorage.setItem(KEY, JSON.stringify({ best: 8, track }));
    expect(createFlightHistory(8).view.hasGhost.value).toBe(false);
  }
  localStorage.setItem(KEY, '{broken');
  localStorage.setItem('missile-launcher:ghost-enabled:v1', 'off');
  const restored = createFlightHistory(8);
  expect(restored.view.hasGhost.value).toBe(false);
  expect(restored.view.ghostEnabled.value).toBe(false);
});

it('survives storage failure and never writes during practice', () => {
  const writer = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw Error('blocked');
  });
  const history = createFlightHistory(0);
  history.begin(0, true);
  finish(history, 100);
  expect(writer).not.toHaveBeenCalled();
  history.begin(0, false);
  finish(history, 20);
  history.begin(20, false);
  expect(history.ghost).toHaveLength(3);
});
