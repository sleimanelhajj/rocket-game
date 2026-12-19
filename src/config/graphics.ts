/**
 * Graphics presets (Low/Medium/High/Ultra) + per-option player overrides → resolved engine settings.
 * Spec: docs/specs/graphics-settings.md — keep in sync.
 */

export type QualityTier = 'low' | 'medium' | 'high' | 'ultra';
export type WaterQuality = 'flat' | 'animated';
export type SkyQuality = 'gradient' | 'physical';

/* ---------- player-facing options (each preset sets all of them; players may override any) ---------- */
export type RenderScale = 0.75 | 1 | 1.5 | 2;
export type TerrainDetail = 'low' | 'medium' | 'high' | 'ultra';
export type ShadowQuality = 'off' | 'low' | 'high' | 'ultra';
export type WaterDetail = 'simple' | 'medium' | 'high' | 'ultra';
export type VegetationLevel = 'off' | 'low' | 'medium' | 'high' | 'ultra';
export type EffectsLevel = 'low' | 'medium' | 'high' | 'ultra';
export type ViewDistance = 'near' | 'medium' | 'far' | 'max';

export interface GraphicsOptions {
  /** Max device-pixel ratio used for rendering. */
  readonly renderScale: RenderScale;
  readonly adaptiveResolution: boolean;
  readonly antialias: boolean;
  readonly terrainDetail: TerrainDetail;
  readonly shadowQuality: ShadowQuality;
  readonly water: WaterDetail;
  readonly vegetation: VegetationLevel;
  readonly effects: EffectsLevel;
  readonly viewDistance: ViewDistance;
  readonly clouds: boolean;
  readonly fog: boolean;
  readonly bloom: boolean;
  /** Screen-space ambient occlusion (GTAO) — contact shadows under trees, rocks and in folds. */
  readonly ambientOcclusion: boolean;
}

export type GraphicsOptionKey = keyof GraphicsOptions;
export type GraphicsOverrides = Partial<GraphicsOptions>;

/** Allowed values per option (settings validation + settings screen). */
export const GRAPHICS_OPTION_VALUES: { readonly [K in GraphicsOptionKey]: readonly GraphicsOptions[K][] } = {
  renderScale: [0.75, 1, 1.5, 2],
  adaptiveResolution: [false, true],
  antialias: [false, true],
  terrainDetail: ['low', 'medium', 'high', 'ultra'],
  shadowQuality: ['off', 'low', 'high', 'ultra'],
  water: ['simple', 'medium', 'high', 'ultra'],
  vegetation: ['off', 'low', 'medium', 'high', 'ultra'],
  effects: ['low', 'medium', 'high', 'ultra'],
  viewDistance: ['near', 'medium', 'far', 'max'],
  clouds: [false, true],
  fog: [false, true],
  bloom: [false, true],
  ambientOcclusion: [false, true],
};

export const GRAPHICS_PRESETS: Readonly<Record<QualityTier, GraphicsOptions>> = Object.freeze({
  low: {
    adaptiveResolution: true,
    renderScale: 1, antialias: false, terrainDetail: 'low', shadowQuality: 'off', water: 'simple',
    vegetation: 'low', effects: 'low', viewDistance: 'near', clouds: false, fog: true, bloom: false,
    ambientOcclusion: false,
  },
  medium: {
    adaptiveResolution: true,
    renderScale: 1.5, antialias: true, terrainDetail: 'medium', shadowQuality: 'low', water: 'medium',
    vegetation: 'medium', effects: 'medium', viewDistance: 'medium', clouds: true, fog: true, bloom: true,
    ambientOcclusion: false,
  },
  high: {
    adaptiveResolution: true,
    renderScale: 2, antialias: true, terrainDetail: 'high', shadowQuality: 'high', water: 'high',
    vegetation: 'high', effects: 'high', viewDistance: 'far', clouds: true, fog: true, bloom: true,
    ambientOcclusion: false,
  },
  ultra: {
    adaptiveResolution: true,
    renderScale: 2, antialias: true, terrainDetail: 'ultra', shadowQuality: 'ultra', water: 'ultra',
    vegetation: 'ultra', effects: 'ultra', viewDistance: 'max', clouds: true, fog: true, bloom: true,
    ambientOcclusion: true,
  },
});

/* ---------- resolved, engine-facing settings ---------- */
export interface GraphicsQualitySettings extends GraphicsOptions {
  /** Preset the options started from (overrides may differ). */
  readonly tier: QualityTier;
  /** True when any option differs from the preset. */
  readonly custom: boolean;
  readonly pixelRatioCap: number;
  /** Photo-textured terrain (terrain-material.md); false = vertex colours (cheapest). */
  readonly terrainTextures: boolean;
  readonly shadows: boolean;
  readonly shadowMapSize: number;
  /** Legacy switch: 'flat' when water is 'simple'. Prefer `waterDetail`. */
  readonly waterQuality: WaterQuality;
  readonly waterDetail: WaterDetail;
  readonly skyQuality: SkyQuality;
  /** Fog end distance; camera far plane should be ≥ this. */
  readonly viewDistanceM: number;
}

const SHADOW_MAP: Readonly<Record<ShadowQuality, number>> = { off: 512, low: 1024, high: 2048, ultra: 4096 };
const VIEW_DISTANCE_M: Readonly<Record<ViewDistance, number>> = { near: 3000, medium: 5000, far: 8000, max: 12000 };

export const QUALITY_TIERS: readonly QualityTier[] = ['low', 'medium', 'high', 'ultra'];

/** Preset + overrides → concrete engine settings. Pure. */
export function resolveGraphics(tier: QualityTier, overrides: GraphicsOverrides = {}): GraphicsQualitySettings {
  const o: GraphicsOptions = { ...GRAPHICS_PRESETS[tier], ...overrides };
  const preset = GRAPHICS_PRESETS[tier];
  const custom = (Object.keys(o) as GraphicsOptionKey[]).some((k) => o[k] !== preset[k]);
  return Object.freeze({
    ...o,
    tier,
    custom,
    pixelRatioCap: o.renderScale,
    terrainTextures: o.terrainDetail !== 'low',
    shadows: o.shadowQuality !== 'off',
    shadowMapSize: SHADOW_MAP[o.shadowQuality],
    waterQuality: o.water === 'simple' ? 'flat' : 'animated',
    waterDetail: o.water,
    skyQuality: o.fog || o.clouds || tier !== 'low' ? 'physical' : 'gradient',
    viewDistanceM: VIEW_DISTANCE_M[o.viewDistance],
  });
}

/** True when two resolved settings have the same preset and option values. */
export function sameGraphics(a: GraphicsQualitySettings, b: GraphicsQualitySettings): boolean {
  if (a.tier !== b.tier) return false;
  return (Object.keys(GRAPHICS_OPTION_VALUES) as GraphicsOptionKey[]).every((k) => a[k] === b[k]);
}

/** Keeps only valid override entries that differ from the preset (so "custom" stays meaningful). */
export function sanitizeGraphicsOverrides(tier: QualityTier, raw: unknown): GraphicsOverrides {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  const out: Record<string, unknown> = {};
  const preset = GRAPHICS_PRESETS[tier];
  for (const key of Object.keys(GRAPHICS_OPTION_VALUES) as GraphicsOptionKey[]) {
    const v = (raw as Record<string, unknown>)[key];
    if ((GRAPHICS_OPTION_VALUES[key] as readonly unknown[]).includes(v) && v !== preset[key]) out[key] = v;
  }
  return out as GraphicsOverrides;
}

export const GRAPHICS_TIERS: Readonly<Record<QualityTier, GraphicsQualitySettings>> = Object.freeze({
  low: resolveGraphics('low'),
  medium: resolveGraphics('medium'),
  high: resolveGraphics('high'),
  ultra: resolveGraphics('ultra'),
});

export const DEFAULT_QUALITY_TIER: QualityTier = 'medium';

export function isQualityTier(value: unknown): value is QualityTier {
  return typeof value === 'string' && (QUALITY_TIERS as readonly string[]).includes(value);
}

/** Parses an untrusted value (saved setting, URL param); falls back to the default tier. */
export function parseQualityTier(value: unknown): QualityTier {
  return isQualityTier(value) ? value : DEFAULT_QUALITY_TIER;
}

export function getGraphicsSettings(tier: QualityTier, overrides: GraphicsOverrides = {}): GraphicsQualitySettings {
  return Object.keys(overrides).length === 0 ? GRAPHICS_TIERS[tier] : resolveGraphics(tier, overrides);
}

export interface DeviceHints {
  /** True for touch-first devices (matchMedia('(pointer: coarse)')). */
  readonly coarsePointer: boolean;
  /** Browser-provided estimates. Memory is in GiB. */
  readonly deviceMemory?: number | undefined;
  readonly hardwareConcurrency?: number | undefined;
}

export function suggestQualityTier(hints: DeviceHints): QualityTier {
  const { hardwareConcurrency: cores, deviceMemory: memory } = hints;
  if (hints.coarsePointer || (cores && cores <= 4) || (memory && memory <= 4)) return 'low';
  return cores && cores <= 6 ? 'medium' : 'high';
}

/** Only flag constrained devices. High is also the default when hints are missing. */
export function suggestLowerPreset(current: QualityTier, hints: DeviceHints): QualityTier | null {
  const suggested = suggestQualityTier(hints);
  if (suggested === 'high' || QUALITY_TIERS.indexOf(current) <= QUALITY_TIERS.indexOf(suggested)) return null;
  return suggested;
}

/** Bound the backing buffer of large screens. Fixed-resolution overrides stay exact. */
export function bufferRatio(dpr: number, g: GraphicsQualitySettings, width: number, height: number) {
  const cap = resolvePixelRatio(dpr, g);
  if (!g.adaptiveResolution || g.renderScale !== GRAPHICS_PRESETS[g.tier].renderScale) return cap;
  const pixels = { low: 1000000, medium: 1800000, high: 3200000, ultra: 8300000 }[g.tier];
  return Math.min(cap, Math.sqrt(pixels / Math.max(1, width * height)));
}

/** Effective renderer pixel ratio: device ratio capped by the tier. */
export function resolvePixelRatio(devicePixelRatio: number, settings: GraphicsQualitySettings): number {
  const dpr = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  return Math.min(dpr, settings.pixelRatioCap);
}
