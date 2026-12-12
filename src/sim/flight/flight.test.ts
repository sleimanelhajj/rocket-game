import { MK1_DART } from '@/config/missiles';
import {
  airDensity,
  authority,
  massFactor,
  rollRateCapRadPerS,
  terminalSpeedMps,
  turnRateCapRadPerS,
} from './index';

const P = MK1_DART;
const FULL_MASS = P.dryMassKg + P.fuelMaxKg;

describe('handling curves (flight-model §2.3)', () => {
  it('authority peaks at corner speed and is floored below stall', () => {
    expect(authority(P, P.cornerSpeedMps)).toBeCloseTo(1, 6);
    expect(authority(P, 0)).toBeCloseTo(P.minAuthority, 6);
    expect(authority(P, P.stallSpeedMps)).toBeCloseTo(P.minAuthority, 6);
    expect(authority(P, 100)).toBeLessThan(1);
    expect(authority(P, 220)).toBeCloseTo((P.cornerSpeedMps / 220) ** P.highSpeedFalloffExp, 6);
  });

  it('a heavier missile turns worse', () => {
    expect(massFactor(P, P.refMassKg)).toBeCloseTo(1, 6);
    expect(massFactor(P, FULL_MASS)).toBeLessThan(1);
    expect(massFactor(P, P.dryMassKg)).toBeGreaterThan(1);
  });

  it('turn cap is limited by peak authority at medium speed', () => {
    const v = 100;
    const expected = P.peakTurnRateRadPerS * authority(P, v) * massFactor(P, FULL_MASS);
    expect(expected).toBeLessThan(P.maxLateralAccelMps2 / v);
    expect(turnRateCapRadPerS(P, v, FULL_MASS)).toBeCloseTo(expected, 6);
  });

  it('turn cap is limited by the G-limit at high speed', () => {
    const v = 220;
    expect(turnRateCapRadPerS(P, v, FULL_MASS)).toBeCloseTo(P.maxLateralAccelMps2 / v, 6);
  });

  it('roll cap scales with authority', () => {
    expect(rollRateCapRadPerS(P, P.cornerSpeedMps)).toBeCloseTo(P.peakRollRateRadPerS, 6);
  });
});

describe('atmosphere', () => {
  it('density decays with altitude above sea level', () => {
    expect(airDensity(0)).toBeCloseTo(1.225, 6);
    expect(airDensity(4000)).toBeCloseTo(1.225 / Math.E, 6);
    expect(airDensity(-50)).toBeCloseTo(1.225, 6);
  });

  it('Mk1 Dart terminal speed at sea level is ~221 m/s', () => {
    expect(terminalSpeedMps(P, 0)).toBeGreaterThan(219);
    expect(terminalSpeedMps(P, 0)).toBeLessThan(223);
  });
});
