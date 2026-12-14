import type { GroundCoverInstance } from './ground-cover-placement';
import { hash01 } from './scatter-placement';
import type { FocusPoint } from './types';

/** Spec: vegetation.md §3.6–7. A tree keeps its design on either side of the LOD boundary. */
const VARIANT_SALT = 89;
export function alternateTree({ x, z }: Pick<FocusPoint, 'x' | 'z'>): boolean {
  return hash01(Math.floor(x), Math.floor(z), VARIANT_SALT) < 0.5;
}

/** Deterministic crown aspect, shared by the near and far trees. */
export function crownWidth(x: number, z: number) {
  return 0.82 + 0.36 * hash01(Math.floor(x), Math.floor(z), 147);
}

/** Red and blue vary in opposite directions for warm and cool foliage. */
export function treeTint(shade: number): [number, number, number] {
  return [1 + 0.16 * shade, 1 + 0.04 * shade, 1 - 0.12 * shade];
}

/** Two oblique waves form dry runs, with shade jitter at their edges. */
export function dryGrass({ x, z, shade, kind }: Pick<GroundCoverInstance, 'x' | 'z' | 'shade' | 'kind'>): boolean {
  return kind === 'grass' && Math.sin(0.18 * x + 0.09 * z) + Math.sin(0.32 * z - 0.07 * x) + 0.65 * shade > 1;
}
