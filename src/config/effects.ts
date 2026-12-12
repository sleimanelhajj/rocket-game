/** Rocket effects tuning. Spec: docs/specs/rocket-effects.md §3 — keep in sync. */
import type { EffectsLevel, GraphicsQualitySettings } from './graphics';

type Vec3 = readonly [number, number, number];

export interface EffectsTierSettings {
  readonly particleBudget: number;
  readonly bloom: boolean;
  readonly engineLight: boolean;
  readonly shockDiamonds: boolean;
}

/** Keyed by the graphics `effects` option; `bloom` here is the default, the graphics `bloom` option wins. */
export const EFFECTS_TIERS: Readonly<Record<EffectsLevel, EffectsTierSettings>> = Object.freeze({
  low: { particleBudget: 300, bloom: false, engineLight: false, shockDiamonds: false },
  medium: { particleBudget: 900, bloom: true, engineLight: true, shockDiamonds: true },
  high: { particleBudget: 1800, bloom: true, engineLight: true, shockDiamonds: true },
  ultra: { particleBudget: 3200, bloom: true, engineLight: true, shockDiamonds: true },
});

/** Effects settings for the resolved graphics settings (effects level + bloom toggle). */
export function effectsSettingsFor(g: Pick<GraphicsQualitySettings, 'effects' | 'bloom'>): EffectsTierSettings {
  return { ...EFFECTS_TIERS[g.effects], bloom: g.bloom };
}

export const EFFECTS_CONFIG = Object.freeze({
  flame: {
    coreLengthM: 1.2,
    plumeLengthM: 4.2,
    coreRadiusM: 0.12,
    plumeRadiusM: 0.26,
    minThrottleScale: 0.25,
    flickerAmount: 0.12,
    hdrIntensity: 10,
    /** Turbofan cruise: a small, faint hot exhaust instead of the booster's rocket flame. */
    cruiseLengthScale: 0.22,
    cruiseRadiusScale: 0.6,
    cruisePower: 0.3,
  },
  light: { intensity: 60, distanceM: 40, flashIntensity: 4000, flashDecayS: 0.6, color: 0xffa050 },
  /** Bloom runs on the emissive buffer only, so threshold can be 0. */
  bloom: { strength: 1.1, radius: 0.5, threshold: 0 },
  /** GTAO (graphics option ambientOcclusion). World-space radius/thickness in metres; strength 0..1 blends toward no AO. */
  ambientOcclusion: { radiusM: 2.5, thicknessM: 2, distanceExponent: 1.4, samples: 12, resolutionScale: 0.5, strength: 0.85 },
  /** HDR multiplier for fire particles (must exceed bloom.threshold to glow). */
  fireIntensity: 6,
  trail: {
    spacingM: 1.6,
    minRatePerS: 30,
    lifeS: 4.5,
    startSizeM: 0.5,
    endSizeM: 7,
    buoyancyMps2: 0.6,
    dragPerS: 1.2,
    windMps: [1.5, 0, 0.5] as Vec3,
    /** Fraction of the missile's velocity a puff keeps (opposite of exhaust direction is added separately). */
    inheritVelocity: 0.05,
    exhaustSpeedMps: 25,
    startColor: [0.8, 0.77, 0.74] as Vec3,
    endColor: [0.6, 0.6, 0.62] as Vec3,
    startAlpha: 0.5,
    /** Turbofan cruise leaves only a faint haze trail (real turbofan exhaust is nearly invisible). */
    cruiseAlphaScale: 0.1,
    cruiseSizeScale: 0.5,
  },
  blast: { puffs: 60, firePuffs: 18, speedMps: 14, lifeS: 3.5, fireLifeS: 0.5, sizeM: [2, 9] as readonly [number, number] },
  explosion: {
    firePuffs: 50,
    smokePuffs: 70,
    fireSpeedMps: 22,
    smokeSpeedMps: 6,
    fireLifeS: 0.9,
    smokeLifeS: 7,
    fireSizeM: [2, 12] as readonly [number, number],
    smokeSizeM: [3, 22] as readonly [number, number],
    smokeBuoyancyMps2: 3,
  },
  separation: { puffs: 14, speedMps: 4, lifeS: 2.2, sizeM: [0.8, 4] as readonly [number, number] },
  splash: { puffs: 70, speedMps: 18, lifeS: 2.5, sizeM: [1.5, 8] as readonly [number, number] },
});

export type EffectsConfig = typeof EFFECTS_CONFIG;
