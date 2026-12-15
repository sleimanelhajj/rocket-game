import { TOMAHAWK } from '@/config/missiles';
import {
  authority,
  massFactor,
  rollRateCapRadPerS,
  turnRateCapRadPerS,
} from './index';

const P = TOMAHAWK;
const FULL_MASS = P.dryMassKg + P.fuelMaxKg;

describe('handling curves', () => {
  it('authority peaks at corner speed and is floored below stall', () => {
    expect(authority(P, P.cornerSpeedMps)).toBeCloseTo(1, 6);
    expect(authority(P, 0)).toBeCloseTo(P.minAuthority, 6);
    expect(authority(P, P.stallSpeedMps)).toBeCloseTo(P.minAuthority, 6);
    expect(authority(P, 100)).toBeLessThan(1);
    expect(authority(P, 220)).toBeCloseTo((P.cornerSpeedMps / 220) ** P.highSpeedFalloffExp, 6);
  });

  it('scales the response around the reference value', () => {
    expect(massFactor(P, P.refMassKg)).toBeCloseTo(1, 6);
    expect(massFactor(P, FULL_MASS)).toBeCloseTo(1);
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
