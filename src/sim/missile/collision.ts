/**
 * Swept surface collision (terrain + sea) and bounds. Spec: docs/specs/flight-model.md §2.5
 */
import { Vector3 } from 'three';
import { COLLISION_BISECT_ITERATIONS, COLLISION_STEP_M } from '@/config/flight';
import type { WorldQuery } from '@/sim/world/types';
import type { CrashCause } from './types';

const sample = new Vector3();

/** Surface height: terrain, or the sea where the terrain is below sea level. */
export function surfaceHeightAt(world: WorldQuery, x: number, z: number): number {
  return Math.max(world.groundHeightAt(x, z), world.seaLevel);
}

function penetrates(world: WorldQuery, p: Vector3, radiusM: number): boolean {
  return p.y - radiusM <= surfaceHeightAt(world, p.x, p.z);
}

/**
 * Finds the first surface contact on the segment `from → to`.
 * Writes the contact point to `out` and returns true, or returns false (no contact).
 */
export function sweepSurface(from: Vector3, to: Vector3, world: WorldQuery, radiusM: number, out: Vector3): boolean {
  if (penetrates(world, from, radiusM)) {
    out.copy(from);
    return true;
  }
  const samples = Math.max(1, Math.ceil(from.distanceTo(to) / COLLISION_STEP_M));
  for (let i = 1; i <= samples; i++) {
    const t = i / samples;
    if (!penetrates(world, sample.lerpVectors(from, to, t), radiusM)) continue;
    let lo = (i - 1) / samples;
    let hi = t;
    for (let k = 0; k < COLLISION_BISECT_ITERATIONS; k++) {
      const mid = (lo + hi) / 2;
      if (penetrates(world, sample.lerpVectors(from, to, mid), radiusM)) hi = mid;
      else lo = mid;
    }
    out.lerpVectors(from, to, hi);
    return true;
  }
  return false;
}

/**
 * Stage 1: any sea contact is a crash. Hook for the dive-capable water medium
 * (research §3.4): replace the 'water' branch with an entry/skip/detonation decision.
 */
export function classifyImpact(world: WorldQuery, contact: Vector3): CrashCause {
  return world.groundHeightAt(contact.x, contact.z) >= world.seaLevel ? 'ground' : 'water';
}

export function isOutOfBounds(world: WorldQuery, p: Vector3): boolean {
  return Math.abs(p.x) > world.halfExtent || Math.abs(p.z) > world.halfExtent;
}
