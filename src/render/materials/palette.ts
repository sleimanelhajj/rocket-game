/**
 * Shared stylized low-poly palette (sRGB hex). Pure data — no Three.js import so it is usable in tests.
 * Spec: docs/specs/environment-sandbox.md §5.
 */

export type TerrainKind = 'seabed' | 'sand' | 'grass' | 'rock' | 'snow';

export const TERRAIN_PALETTE: Readonly<Record<TerrainKind, number>> = {
  seabed: 0x8a8360,
  sand: 0xe0cf94,
  grass: 0x6f9e4c,
  rock: 0x857a6c,
  snow: 0xf2f4f7,
};

export const PALETTE = {
  waterDeep: 0x1f5f8b,
  waterShallow: 0x3f9fbf,
  padConcrete: 0xb9b6ae,
  padMarking: 0xf2b134,
  sunLight: 0xfff1dc,
  hemiSky: 0xbfd8f2,
  hemiGround: 0x5d5a48,
  /** Generic neutral surfaces for props/launcher placeholders. */
  metalGrey: 0x8c939b,
  militaryGreen: 0x5b6b45,
  warningRed: 0xd2412f,
} as const;

export type PaletteKey = keyof typeof PALETTE;

/** sRGB transfer function → linear (IEC 61966-2-1). */
export function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/** Hex sRGB colour → linear RGB triple in [0, 1] (what vertex colour attributes expect). */
export function hexToLinearRgb(hex: number): [number, number, number] {
  const r = ((hex >> 16) & 0xff) / 255;
  const g = ((hex >> 8) & 0xff) / 255;
  const b = (hex & 0xff) / 255;
  return [srgbToLinear(r), srgbToLinear(g), srgbToLinear(b)];
}
