// @vitest-environment jsdom
import { Quaternion, Vector3 } from 'three';
import { ArcRun } from '@/sim/arc-run';
import { DEFAULT_CAREER } from '@/config/career';
import { NEUTRAL_CONTROLS } from '@/core';
import { createFlightHistory } from './flight-history';

const KEY = 'missile-launcher:ghost:v1';
beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

it('leaves obsolete track storage untouched even on interrupted runs', () => {
  localStorage.setItem(KEY, 'old track');
  const read = vi.spyOn(Storage.prototype, 'getItem');
  const write = vi.spyOn(Storage.prototype, 'setItem');
  const history = createFlightHistory();
  history.begin();
  history.record(step(1, 8));
  history.close();
  expect(history.view.report.value?.peakDistanceM).toBe(8);
  expect(read).not.toHaveBeenCalled();
  expect(write).not.toHaveBeenCalled();
  expect(localStorage.getItem(KEY)).toBe('old track');
});

it('observes a complete fixed-step run without writing to its shared render snapshot', () => {
  const world = { groundHeightAt: () => 23, seaLevel: -1, halfExtent: 100000 };
  const pad = { x: 0, z: 0, heightM: 23 };
  const pose = { position: new Vector3(0, 27, 0), orientation: new Quaternion() };
  const run = new ArcRun(world, pad, DEFAULT_CAREER.levels, 20, pose);
  const history = createFlightHistory();
  history.begin();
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

it('reports only peaks across every tick, including backtracking between replay frames', () => {
  const history = createFlightHistory();
  history.begin();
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
  history.begin();
  expect(history.view.report.value).toBeNull();
});

it('collects only maxima without reading pose data or writing a replay', () => {
  const history = createFlightHistory();
  history.begin();
  const frame = step(0);
  const pose = vi.fn(() => new Quaternion());
  Object.defineProperty(frame, 'visualOrientation', { get: pose });
  history.record(frame);
  history.record(step(6, 18, 'crashed'));
  expect(pose).not.toHaveBeenCalled();
  expect(history.view.report.value).toEqual({ peakSpeedMps: 6, peakAltitudeM: 5, peakDistanceM: 18 });
  expect(Object.keys(history.view)).toEqual(['report']);
  expect(localStorage.getItem(KEY)).toBeNull();
});
