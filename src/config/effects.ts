/** Rocket effects tuning. Spec: docs/specs/rocket-effects.md §3 — keep in sync. */
import type { EffectsLevel, GraphicsQualitySettings } from './graphics';

type Vec3 = readonly [number, number, number];

export interface EffectsTierSettings {
  readonly level?: EffectsLevel;
  readonly particleBudget: number;
  readonly bloom: boolean;
  readonly engineLight: boolean;
  readonly shockDiamonds: boolean;
  readonly dustPuffs: number;
  readonly shimmer: boolean;
}

/** Keyed by the graphics `effects` option; `bloom` here is the default, the graphics `bloom` option wins. */
export const EFFECTS_TIERS: Readonly<Record<EffectsLevel, EffectsTierSettings>> = Object.freeze({
  low: {
    level: 'low',
    particleBudget: 300,
    bloom: false,
    engineLight: false,
    shockDiamonds: false,
    dustPuffs: 0,
    shimmer: false,
  },
  medium: {
    level: 'medium',
    particleBudget: 900,
    bloom: true,
    engineLight: true,
    shockDiamonds: true,
    dustPuffs: 24,
    shimmer: false,
  },
  high: {
    level: 'high',
    particleBudget: 1800,
    bloom: true,
    engineLight: true,
    shockDiamonds: true,
    dustPuffs: 40,
    shimmer: true,
  },
  ultra: {
    level: 'ultra',
    particleBudget: 3200,
    bloom: true,
    engineLight: true,
    shockDiamonds: true,
    dustPuffs: 40,
    shimmer: true,
  },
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
  ambientOcclusion: { radiusM: 2.5, thicknessM: 2, distanceExponent: 1.4, samples: 9, ultraSamples: 12, resolutionScale: 0.5, strength: 0.85 },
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
  dust: {
    radiusM: [1.5, 3] as const, liftM: 0.18, jitter: 0.4,
    radialMps: [8, 13] as const, upMps: [0.1, 0.6] as const, dragPerS: 1.1,
    lifeS: [1.1, 1.8] as const, diameterM: [0.45, 2.6] as const, opacity: 0.55,
    startColor: [0.48, 0.31, 0.15] as Vec3, endColor: [0.72, 0.61, 0.46] as Vec3,
  },
  shimmer: { offsetM: 3.8, radiusM: 1.35, cruiseScale: 0.55, maxRadius: 0.12, peakPx: 2.5, speedX: 12, speedY: 17, waveX: 23, waveY: 17 },
  groundImpact: {
    clouds: 24, dust: 32, flecks: 40, noiseSize: 128,
    flashIntensity: 850, flashDecayS: 0.13,
    coolS: [0.5, 0.95] as const, dustRadius: [6, 9] as const,
  },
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

/** Per-model timing (effect seconds) and relative size of the second flare. */
interface CourseBurst {
  readonly delay: number;
  readonly spread: number;
  readonly rise: number;
  readonly heat: number;
  readonly masonry?: boolean;
}

const COURSE_BURSTS: Readonly<Record<string, CourseBurst>> = {
  Tank: { delay: 0.30, spread: 1.12, rise: 1.55, heat: 1.15 },
  Truck: { delay: 0.23, spread: 0.8, rise: 0.93, heat: 1 },
  Radar: { delay: 0.15, spread: 0.94, rise: 1.22, heat: 0.86 },
  Barracks: { delay: 0.17, spread: 1.65, rise: 0.54, heat: 0.54, masonry: true },
  Hangar: { delay: 0.18, spread: 2.1, rise: 0.7, heat: 0.62, masonry: true },
  JetA: { delay: 0.25, spread: 1.38, rise: 0.98, heat: 1.1 },
  JetB: { delay: 0.27, spread: 1.44, rise: 1.05, heat: 1.1 },
  DefenceSystem: { delay: 0.21, spread: 1.03, rise: 1.2, heat: 1 },
  DefenceBattery: { delay: 0.34, spread: 1.52, rise: 1.36, heat: 1.16 },
};

export function courseBurstFor(model: string): CourseBurst {
  return COURSE_BURSTS[model] ?? COURSE_BURSTS.Truck!;
}
