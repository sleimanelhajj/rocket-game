import { Vector3 } from 'three';
import { NEUTRAL_CONTROLS, type ControlState } from '@/core';
import { MK1_DART } from '@/config/missiles';
import { LAUNCHER_CONFIG } from '@/config/launcher';
import type { WorldQuery } from '@/sim/world/types';
import { createFlightSession } from './flight-session';

const flatWorld: WorldQuery = { groundHeightAt: () => 8, seaLevel: 0, halfExtent: 1000 };
const pad = { x: 0, z: 0, heightM: 8 };
const ctl = (o: Partial<ControlState> = {}): ControlState => ({ ...NEUTRAL_CONTROLS, ...o });
const DT = 1 / 60;

const make = () => createFlightSession({ world: flatWorld, pad, params: MK1_DART, launcher: LAUNCHER_CONFIG });

describe('flight session', () => {
  it('starts on the launcher, pitched up by the rail elevation, full fuel', () => {
    const s = make();
    expect(s.missile.phase).toBe('onLauncher');
    expect(s.missile.position.y).toBeCloseTo(pad.heightM + LAUNCHER_CONFIG.railHeightM);
    const fwd = new Vector3(0, 0, 1).applyQuaternion(s.missile.orientation);
    expect(Math.asin(fwd.y) * (180 / Math.PI)).toBeCloseTo(LAUNCHER_CONFIG.elevationDeg, 3);
    expect(s.missile.fuelKg).toBe(MK1_DART.fuelMaxKg);
  });

  it('emits launched exactly once when launch is pressed', () => {
    const s = make();
    expect(s.step(ctl(), DT)).toEqual([]);
    const ev = s.step(ctl({ launch: true }), DT);
    expect(ev.map((e) => e.type)).toEqual(['launched']);
    expect(s.step(ctl({ launch: true }), DT)).toEqual([]);
  });

  it('emits boosterSeparated once when the boost phase ends', () => {
    const s = make();
    s.step(ctl({ launch: true }), DT);
    const events = [];
    for (let i = 0; i < (MK1_DART.boostDurationS + 1) / DT; i++) events.push(...s.step(ctl({ pitch: 0.2 }), DT));
    expect(events.filter((e) => e.type === 'boosterSeparated')).toHaveLength(1);
    expect(s.missile.phase).toBe('flight');
  });

  it('emits crashed exactly once with crash info, then stays crashed', () => {
    const s = make();
    s.step(ctl({ launch: true }), DT);
    const events = [];
    for (let i = 0; i < 60 * 60 && s.missile.phase !== 'crashed'; i++) events.push(...s.step(ctl({ pitch: -1 }), DT));
    const crashes = events.filter((e) => e.type === 'crashed');
    expect(crashes).toHaveLength(1);
    expect(crashes[0]?.type === 'crashed' && crashes[0].crash.cause).toBe('ground');
    expect(s.step(ctl(), DT)).toEqual([]);
  });

  it('reset puts a fresh missile back on the launcher', () => {
    const s = make();
    s.step(ctl({ launch: true }), DT);
    for (let i = 0; i < 120; i++) s.step(ctl(), DT);
    s.reset();
    expect(s.missile.phase).toBe('onLauncher');
    expect(s.missile.fuelKg).toBe(MK1_DART.fuelMaxKg);
    expect(s.missile.position.y).toBeCloseTo(pad.heightM + LAUNCHER_CONFIG.railHeightM);
  });

  it('exposes HUD readout', () => {
    const s = make();
    const hud = s.hud();
    expect(hud.phase).toBe('onLauncher');
    expect(hud.fuelFraction).toBe(1);
  });
});
