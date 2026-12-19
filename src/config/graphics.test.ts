import {
  GRAPHICS_OPTION_VALUES,
  GRAPHICS_PRESETS,
  resolveGraphics,
  sameGraphics,
  sanitizeGraphicsOverrides,
} from './graphics';
import {
  DEFAULT_QUALITY_TIER,
  GRAPHICS_TIERS,
  QUALITY_TIERS,
  getGraphicsSettings,
  isQualityTier,
  parseQualityTier,
  resolvePixelRatio,
  bufferRatio,
  suggestQualityTier,
  suggestLowerPreset,
} from './graphics';

describe('graphics quality tiers', () => {
  it('only recommends a lower preset when device hints suggest Low or Medium', () => {
    const desktop = { coarsePointer: false };
    const sixCores = { ...desktop, hardwareConcurrency: 6 };
    expect(suggestLowerPreset('high', { coarsePointer: true })).toBe('low');
    expect(suggestLowerPreset('medium', { ...desktop, deviceMemory: 4 })).toBe('low');
    expect(suggestLowerPreset('ultra', sixCores)).toBe('medium');
    expect(suggestLowerPreset('medium', sixCores)).toBeNull();
    expect(suggestLowerPreset('low', sixCores)).toBeNull();
    expect(suggestLowerPreset('ultra', desktop)).toBeNull();
    expect(suggestLowerPreset('ultra', { ...desktop, hardwareConcurrency: 16 })).toBeNull();
  });

  it('keeps adaptive resolution optional on each preset and validates the saved override', () => {
    for (const tier of QUALITY_TIERS) {
      expect(GRAPHICS_TIERS[tier].adaptiveResolution).toBe(true);
      expect(sanitizeGraphicsOverrides(tier, { adaptiveResolution: false })).toEqual({ adaptiveResolution: false });
      expect(sanitizeGraphicsOverrides(tier, { adaptiveResolution: 'false' })).toEqual({});
    }
  });

  it('defines every tier with a matching id', () => {
    for (const tier of QUALITY_TIERS) expect(GRAPHICS_TIERS[tier].tier).toBe(tier);
    expect(getGraphicsSettings('low')).toBe(GRAPHICS_TIERS.low);
  });

  it('recognises and parses tier ids, falling back to the default', () => {
    expect(isQualityTier('high')).toBe(true);
    expect(isQualityTier('ultra')).toBe(true);
    expect(isQualityTier('extreme')).toBe(false);
    expect(isQualityTier(3)).toBe(false);
    expect(parseQualityTier('low')).toBe('low');
    expect(parseQualityTier('nope')).toBe(DEFAULT_QUALITY_TIER);
    expect(parseQualityTier(undefined)).toBe(DEFAULT_QUALITY_TIER);
  });

  it('caps the pixel ratio per tier and sanitises bad input', () => {
    expect(resolvePixelRatio(3, GRAPHICS_TIERS.low)).toBe(1);
    expect(resolvePixelRatio(3, GRAPHICS_TIERS.medium)).toBe(1.5);
    expect(resolvePixelRatio(3, GRAPHICS_TIERS.high)).toBe(2);
    expect(resolvePixelRatio(1, GRAPHICS_TIERS.high)).toBe(1);
    expect(resolvePixelRatio(NaN, GRAPHICS_TIERS.low)).toBe(1);
    expect(resolvePixelRatio(-2, GRAPHICS_TIERS.low)).toBe(1);
  });

  it('limits oversized drawing buffers without clamping manual resolution', () => {
    for (const tier of ['low', 'medium', 'high', 'ultra'] as const) {
      const g = resolveGraphics(tier);
      const d = bufferRatio(2, g, 3840, 2160);
      expect(d * d * 3840 * 2160).toBeLessThanOrEqual(
        { low: 1, medium: 1.8, high: 3.2, ultra: 8.3 }[tier] * 1e6 + 1,
      );
      expect(bufferRatio(2, resolveGraphics(tier, { adaptiveResolution: false }), 3840, 2160)).toBe(
        g.pixelRatioCap,
      );
    }
  });
  it('scales cost monotonically from low to ultra', () => {
    const { low, medium, high, ultra } = GRAPHICS_TIERS;
    expect(high.shadowMapSize).toBeLessThanOrEqual(ultra.shadowMapSize);
    expect(high.viewDistanceM).toBeLessThanOrEqual(ultra.viewDistanceM);
    expect(low.shadows).toBe(false);
    expect(low.terrainTextures).toBe(false);
    expect(high.terrainTextures).toBe(true);
    expect(low.shadowMapSize).toBeLessThanOrEqual(high.shadowMapSize);
    expect(low.viewDistanceM).toBeLessThanOrEqual(medium.viewDistanceM);
    expect(medium.viewDistanceM).toBeLessThanOrEqual(high.viewDistanceM);
  });

  it('keeps the mobile pixel-ratio budget (≤ 1.5) on low and medium', () => {
    expect(GRAPHICS_TIERS.low.pixelRatioCap).toBeLessThanOrEqual(1.5);
    expect(GRAPHICS_TIERS.medium.pixelRatioCap).toBeLessThanOrEqual(1.5);
  });

  it('suggests low for touch devices and constrained desktops', () => {
    expect(suggestQualityTier({ coarsePointer: true, hardwareConcurrency: 16 })).toBe('low');
    expect(suggestQualityTier({ coarsePointer: false, hardwareConcurrency: 16 })).toBe('high');
    expect(suggestQualityTier({ coarsePointer: false, hardwareConcurrency: 4 })).toBe('low');
    expect(suggestQualityTier({ coarsePointer: false, hardwareConcurrency: 6 })).toBe('medium');
    expect(suggestQualityTier({ coarsePointer: false, deviceMemory: 4 })).toBe('low');
    expect(suggestQualityTier({ coarsePointer: false })).toBe('high');
  });
});

describe('graphics presets and overrides', () => {
  it('every preset uses only allowed option values', () => {
    for (const tier of QUALITY_TIERS) {
      const p = GRAPHICS_PRESETS[tier];
      for (const k of Object.keys(GRAPHICS_OPTION_VALUES) as (keyof typeof p)[]) {
        expect(GRAPHICS_OPTION_VALUES[k] as readonly unknown[]).toContain(p[k]);
      }
    }
  });

  it('ultra is the richest preset: everything on, every level at maximum', () => {
    const u = GRAPHICS_TIERS.ultra;
    expect(u.clouds && u.fog && u.bloom && u.antialias && u.shadows).toBe(true);
    expect([u.terrainDetail, u.shadowQuality, u.water, u.vegetation, u.effects]).toEqual(['ultra', 'ultra', 'ultra', 'ultra', 'ultra']);
    expect(u.viewDistance).toBe('max');
  });

  it('ambient occlusion is on for ultra only, and can be overridden', () => {
    expect(QUALITY_TIERS.map((t) => GRAPHICS_TIERS[t].ambientOcclusion)).toEqual([false, false, false, true]);
    expect(GRAPHICS_OPTION_VALUES.ambientOcclusion).toEqual([false, true]);
    expect(getGraphicsSettings('medium', { ambientOcclusion: true }).ambientOcclusion).toBe(true);
    expect(sanitizeGraphicsOverrides('high', { ambientOcclusion: 'yes' })).toEqual({});
  });

  it('low stays cheap: no clouds, bloom, shadows or terrain atlas', () => {
    const l = GRAPHICS_TIERS.low;
    expect([l.clouds, l.bloom, l.shadows, l.terrainTextures]).toEqual([false, false, false, false]);
    expect(l.vegetation).toBe('low');
    expect(l.waterQuality).toBe('flat');
  });

  it('applies overrides on top of the preset and marks the result custom', () => {
    const g = resolveGraphics('high', { clouds: false, shadowQuality: 'off', terrainDetail: 'ultra' });
    expect(g.custom).toBe(true);
    expect(g.clouds).toBe(false);
    expect(g.shadows).toBe(false);
    expect(g.terrainDetail).toBe('ultra');
    expect(g.bloom).toBe(true);
    expect(resolveGraphics('high').custom).toBe(false);
  });

  it('sanitizes overrides: drops unknown keys, bad values and values equal to the preset', () => {
    expect(sanitizeGraphicsOverrides('medium', { clouds: false, fog: 'yes', bogus: 1, bloom: true, renderScale: 3 })).toEqual({ clouds: false });
    expect(sanitizeGraphicsOverrides('low', null)).toEqual({});
    expect(sanitizeGraphicsOverrides('low', [1])).toEqual({});
  });

  it('sameGraphics compares preset and options', () => {
    expect(sameGraphics(resolveGraphics('high'), resolveGraphics('high', {}))).toBe(true);
    expect(sameGraphics(resolveGraphics('high'), resolveGraphics('high', { fog: false }))).toBe(false);
    expect(sameGraphics(resolveGraphics('high'), resolveGraphics('ultra'))).toBe(false);
  });
});
