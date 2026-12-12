/**
 * Missile model presets. Every value mirrors docs/specs/missile-baseline.md §3;
 * equations that consume them: docs/specs/flight-model.md.
 */
export interface MissileParams {
  readonly id: string;
  readonly name: string;
  // Airframe (descriptive; visuals come from the GLB, collision uses collisionRadiusM)
  readonly lengthM: number;
  readonly diameterM: number;
  readonly wingspanM: number;
  // Mass
  readonly dryMassKg: number;
  readonly fuelMaxKg: number;
  readonly refMassKg: number;
  readonly massTurnExponent: number;
  /** Solid booster mass, carried on the launcher and during boost, dropped at burnout (0 = no separate booster). */
  readonly boosterMassKg: number;
  // Propulsion
  readonly maxThrustN: number;
  readonly burnRateKgPerS: number;
  readonly burnExponent: number;
  readonly throttleSlewPerS: number;
  // Aero
  readonly dragAreaM2: number;
  readonly aoaDragFactor: number;
  readonly gripPerS: number;
  readonly inducedDragPerS: number;
  // Handling
  readonly peakTurnRateRadPerS: number;
  readonly cornerSpeedMps: number;
  readonly stallSpeedMps: number;
  readonly highSpeedFalloffExp: number;
  readonly minAuthority: number;
  readonly maxLateralAccelMps2: number;
  readonly rateResponseS: number;
  readonly peakRollRateRadPerS: number;
  readonly weathervaneRatePerS: number;
  // Cosmetic bank-to-turn
  readonly bankPerYawRate: number;
  readonly bankResponseS: number;
  // Launch
  readonly launchSpeedMps: number;
  readonly boostDurationS: number;
  readonly boostThrustN: number;
  readonly initialThrottle: number;
  // Collision
  readonly collisionRadiusM: number;
}

/** Baseline missile "Mk1 Dart" — docs/specs/missile-baseline.md */
export const MK1_DART: MissileParams = Object.freeze({
  id: 'mk1-dart',
  name: 'Mk1 Dart',
  lengthM: 3.2,
  diameterM: 0.34,
  wingspanM: 1.0,
  dryMassKg: 220,
  fuelMaxKg: 80,
  refMassKg: 260,
  massTurnExponent: 0.5,
  boosterMassKg: 0,
  maxThrustN: 12_000,
  burnRateKgPerS: 1.0,
  burnExponent: 1.0,
  throttleSlewPerS: 1.5,
  dragAreaM2: 0.4,
  aoaDragFactor: 3.0,
  gripPerS: 4.0,
  inducedDragPerS: 0.3,
  peakTurnRateRadPerS: Math.PI / 2,
  cornerSpeedMps: 140,
  stallSpeedMps: 55,
  highSpeedFalloffExp: 0.6,
  minAuthority: 0.15,
  maxLateralAccelMps2: 196.2,
  rateResponseS: 0.12,
  peakRollRateRadPerS: 3.0,
  weathervaneRatePerS: 1.5,
  bankPerYawRate: 0.5,
  bankResponseS: 0.25,
  launchSpeedMps: 30,
  boostDurationS: 1.5,
  boostThrustN: 18_000,
  initialThrottle: 1.0,
  collisionRadiusM: 0.3,
});

/**
 * Tomahawk-class subsonic cruise missile at real scale — docs/specs/missile-tomahawk.md.
 * Public figures: 5.56 m (6.25 m with booster), Ø 0.52 m, span 2.67 m, ~1 300 kg (~1 600 kg with booster),
 * ~880 km/h cruise on a ~3.1 kN turbofan, solid booster ~26.7 kN for ~12 s.
 * Handling values (turn rate, G limit, response) are not public: game-chosen, see the spec.
 */
export const TOMAHAWK: MissileParams = Object.freeze({
  id: 'tomahawk',
  name: 'Tomahawk',
  lengthM: 5.56,
  diameterM: 0.52,
  wingspanM: 2.67,
  dryMassKg: 940,
  fuelMaxKg: 360,
  refMassKg: 1300,
  massTurnExponent: 0.5,
  boosterMassKg: 270,
  maxThrustN: 3_100,
  burnRateKgPerS: 0.065,
  burnExponent: 1.0,
  throttleSlewPerS: 0.35,
  dragAreaM2: 0.0843,
  aoaDragFactor: 4.0,
  gripPerS: 2.5,
  inducedDragPerS: 0.25,
  peakTurnRateRadPerS: 0.7,
  cornerSpeedMps: 200,
  stallSpeedMps: 75,
  highSpeedFalloffExp: 0.6,
  minAuthority: 0.12,
  maxLateralAccelMps2: 98.1,
  rateResponseS: 0.25,
  peakRollRateRadPerS: 1.8,
  weathervaneRatePerS: 1.0,
  bankPerYawRate: 0.9,
  bankResponseS: 0.4,
  launchSpeedMps: 20,
  boostDurationS: 12,
  boostThrustN: 26_700,
  initialThrottle: 1.0,
  collisionRadiusM: 0.26,
});
