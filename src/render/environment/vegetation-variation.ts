import { createNoise2D } from '@/sim/world/noise';
import { woodlandCover } from './terrain-countryside';
import type { ScatterInstance } from './scatter-placement';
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

const soil = createNoise2D(912);
const meadow = createNoise2D(1248);

/** Stable species and growth form, shared by the detailed model and orthographic bakes. */
export function treeDesign(p: ScatterInstance, seaLevel: number) {
  const { x, y, z } = p;
  const pick = hash01(Math.floor(x), Math.floor(z), 471);
  if (pick < 0.023) return 5; // snapped crown
  if (pick < 0.07 + 0.36 * (1 - woodlandCover(x, z))) return 4;
  const climate = soil(x / 117, z / 117) + (y - seaLevel - 110) / 415;
  const species = hash01(Math.floor(x), Math.floor(z), 884);
  const second = species < 0.49 + climate * 0.52;
  return (second ? 2 : 0) + Number(alternateTree(p));
}

/** Small clustered blooms, drier swards and woodland litter occupy different microsites. */
export function plantDesign({ x, z, kind }: GroundCoverInstance) {
  const pick = hash01(Math.floor(x * 5), Math.floor(z * 5), 702);
  const forest = woodlandCover(x, z);
  const variant = soil(x / 21, z / 21) > 0 ? 'B' : 'A';
  if (kind === 'bush') {
    if (pick < forest * 0.12) return 'Stump_' + variant;
    if (pick < forest * 0.26) return 'Limb_' + variant;
    return 'Bush_' + variant;
  }
  const flower = meadow(x / 5.4, z / 5.4);
  if (forest > 0.6 && pick < 0.15 + flower * 0.52) return 'Fern_' + variant;
  if (flower > 0.24 && pick < 0.36) return variant === 'B' ? 'Grass_Daisy' : 'Grass_Buttercup';
  if (soil(x / 12, z / 12) < -0.33 && pick < 0.63) return 'Grass_C';
  if (pick < 0.24 + forest * 0.18) return 'Grass_D';
  return pick > 0.76 || flower > 0.11 ? 'Grass_B' : 'Grass_A';
}

/** Broad banks of scrub with clear meadow between, favouring the forest margins. */
export function shrubBank({ x, z }: GroundCoverInstance) {
  const habitat = woodlandCover(x, z);
  const bank = soil(x / 26, z / 26) + meadow(x / 10.2, z / 10.2) * 0.2;
  return bank > 0.56 - 0.29 * habitat || bank < -0.66;
}

/** Clumps of taller stems carry further, breaking up the camera-centred fade. */
export function meadowPatch({ x, z }: Pick<GroundCoverInstance, 'x' | 'z'>) {
  const broad = soil((x + 6) / 26, z / 26);
  const small = meadow(x / 7, (z + 3) / 7);
  return Math.max(0, Math.min(1, 0.51 + 0.82 * broad + 0.42 * small));
}
