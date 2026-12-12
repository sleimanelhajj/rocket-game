import { Vector3 } from 'three';
import { MK1_DART } from '@/config/missiles';
import { COLLISION_STEP_M } from '@/config/flight';
import { createFlyingMissileState, stepMissile } from './index';
import type { MissileState } from './index';
import { DT, controls, flatWorld, levelPose, poseFacing, worldFrom } from './test-helpers';
import type { WorldQuery } from '@/sim/world/types';

const P = MK1_DART;

function runUntilCrash(s: MissileState, world: WorldQuery, maxSeconds = 30) {
  for (let i = 0; i < maxSeconds / DT && s.phase !== 'crashed'; i++) stepMissile(s, controls(), P, world, DT);
  return s;
}

describe('crash detection (flight-model §2.5)', () => {
  it('crashes on the ground from a fake WorldQuery', () => {
    const world = flatWorld(100, 0);
    const s = createFlyingMissileState(P, poseFacing(new Vector3(0, 150, 0), new Vector3(0, -1, 1)), 200);
    runUntilCrash(s, world);
    expect(s.phase).toBe('crashed');
    expect(s.crash?.cause).toBe('ground');
    expect(s.crash?.position.y).toBeCloseTo(100 + P.collisionRadiusM, 0);
    expect(s.position.y).toBeGreaterThanOrEqual(100);
    expect(s.velocity.length()).toBe(0);
    expect(s.crash?.speedMps).toBeGreaterThan(150);
  });

  it('crashes on the sea surface where terrain is below sea level', () => {
    const world = flatWorld(-50, 0);
    const s = createFlyingMissileState(P, poseFacing(new Vector3(0, 60, 0), new Vector3(0, -1, 2)), 180);
    runUntilCrash(s, world);
    expect(s.crash?.cause).toBe('water');
    expect(s.crash?.position.y).toBeCloseTo(P.collisionRadiusM, 0);
  });

  it('does not tunnel through a thin ridge at high speed', () => {
    // wall one COLLISION_STEP_M thick, 200 m high, at z = 100..102
    const world = worldFrom((_x, z) => (z >= 100 && z <= 100 + COLLISION_STEP_M ? 200 : 0), -10);
    const s = createFlyingMissileState(P, levelPose(0, 50, 0), 220);
    runUntilCrash(s, world, 5);
    expect(s.crash?.cause).toBe('ground');
    expect(s.crash?.position.z).toBeGreaterThan(99);
    expect(s.crash?.position.z).toBeLessThan(100.5);
  });

  it('crashes when leaving the playable area', () => {
    const world = flatWorld(0, -10, 500);
    const s = createFlyingMissileState(P, levelPose(0, 300, 400), 200);
    runUntilCrash(s, world);
    expect(s.crash?.cause).toBe('outOfBounds');
    expect(Math.abs(s.crash?.position.z ?? 0)).toBeGreaterThan(500);
  });

  it('a crashed missile is frozen', () => {
    const world = flatWorld(100, 0);
    const s = createFlyingMissileState(P, poseFacing(new Vector3(0, 120, 0), new Vector3(0, -1, 1)), 200);
    runUntilCrash(s, world);
    const frozen = JSON.stringify(s);
    stepMissile(s, controls({ pitch: 1 }), P, world, DT);
    expect(JSON.stringify(s)).toBe(frozen);
  });
});
