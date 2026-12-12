/** Pure lathe profile for the placeholder missile body (x = radius, y = axis). */
import { Vector2 } from 'three';

export interface ProfileDims {
  readonly lengthM: number;
  readonly bodyRadiusM: number;
  readonly noseLengthM: number;
}

const NOSE_STEPS = 6;
const TAIL_NOZZLE_RATIO = 0.75;

export function buildMissileProfile(d: ProfileDims): Vector2[] {
  const half = d.lengthM / 2;
  const r = d.bodyRadiusM;
  const noseStart = half - d.noseLengthM;
  const pts = [new Vector2(0, -half), new Vector2(r * TAIL_NOZZLE_RATIO, -half), new Vector2(r, -half + r * 0.5)];
  pts.push(new Vector2(r, noseStart));
  for (let i = 1; i <= NOSE_STEPS; i++) {
    const t = i / NOSE_STEPS; // ogive-ish: radius falls off with cos
    pts.push(new Vector2(i === NOSE_STEPS ? 0 : r * Math.cos((t * Math.PI) / 2), noseStart + t * d.noseLengthM));
  }
  return pts;
}
