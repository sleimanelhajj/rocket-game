import { Vector3 } from 'three';
import { TOMAHAWK, MK1_DART } from '@/config/missiles';
import { massKg, turnRateCapRadPerS } from '@/sim/flight';
import { createMissileState, stepMissile } from './index';
import { DT, controls, poseFacing, worldFrom } from './test-helpers';

const P = TOMAHAWK;
const RHO0 = 1.225;
const G = 9.80665;
const openSea = worldFrom(() => -1e6, 0);

function launchAt30(seconds: number) {
  const fwd = new Vector3(0, Math.sin(Math.PI / 6), Math.cos(Math.PI / 6));
  const s = createMissileState(P, poseFacing(new Vector3(0, 10, 0), fwd));
  stepMissile(s, controls({ launch: true }), P, openSea, DT);
  for (let i = 0; i < seconds / DT; i++) stepMissile(s, controls(), P, openSea, DT);
  return s;
}

describe('Tomahawk preset (missile-tomahawk.md)', () => {
  it('uses the public airframe figures', () => {
    expect(P.lengthM).toBeCloseTo(5.56);
    expect(P.diameterM).toBeCloseTo(0.52);
    expect(P.wingspanM).toBeCloseTo(2.67);
    expect(massKg(P, P.fuelMaxKg)).toBeCloseTo(1300, -1);
    expect(massKg(P, P.fuelMaxKg, true)).toBeCloseTo(1300 + P.boosterMassKg, -1);
    expect(P.boosterMassKg).toBeGreaterThan(200);
  });

  it('cruises at about 880 km/h at sea level on turbofan thrust', () => {
    const vTop = Math.sqrt((2 * P.maxThrustN) / (RHO0 * P.dragAreaM2));
    expect(vTop * 3.6).toBeGreaterThan(860);
    expect(vTop * 3.6).toBeLessThan(900);
  });

  it('booster burns ~12 s, then the booster mass is gone and the turbofan takes over', () => {
    const s = launchAt30(P.boostDurationS - 0.5);
    expect(s.phase).toBe('boost');
    const after = launchAt30(P.boostDurationS + 0.5);
    expect(after.phase).toBe('flight');
    const speed = after.velocity.length();
    expect(speed).toBeGreaterThan(150); // ~0.5–0.8 Mach after the booster
    expect(speed).toBeLessThan(280);
  });

  it('turbofan fuel lasts far longer than any flight on the island (realistic endurance)', () => {
    expect(P.fuelMaxKg / P.burnRateKgPerS / 60).toBeGreaterThan(60); // minutes
  });

  it('turns much wider than the arcade Mk1 Dart at cruise speed', () => {
    const v = 245;
    const radius = (r: typeof P) => v / turnRateCapRadPerS(r, v, massKg(r, r.fuelMaxKg));
    expect(radius(P)).toBeGreaterThan(300);
    expect(radius(P)).toBeGreaterThan(radius(MK1_DART) * 1.5);
    expect(P.maxLateralAccelMps2 / G).toBeLessThanOrEqual(12);
  });
});
