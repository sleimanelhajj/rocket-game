import { Quaternion, Vector3 } from 'three';
import { MK1_DART } from '@/config/missiles';
import { createFlyingMissileState } from '@/sim';
import { interpolateSnapshot } from './interpolate';

describe('interpolateSnapshot', () => {
  const s = createFlyingMissileState(MK1_DART, { position: new Vector3(0, 100, 0), orientation: new Quaternion() }, 100);
  s.prevPosition.set(0, 100, 0);
  s.position.set(0, 100, 10);

  it('returns previous pose at alpha 0 and current at alpha 1', () => {
    expect(interpolateSnapshot(s, 0).position.z).toBeCloseTo(0);
    expect(interpolateSnapshot(s, 1).position.z).toBeCloseTo(10);
  });

  it('lerps position in between', () => {
    expect(interpolateSnapshot(s, 0.25).position.z).toBeCloseTo(2.5);
  });
});
