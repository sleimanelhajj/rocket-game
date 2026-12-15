/** Retained handling preset for the fixed-step Distance Run controller. */
export const TOMAHAWK = Object.freeze({
  dryMassKg: 940,
  fuelMaxKg: 360,
  refMassKg: 1300,
  massTurnExponent: 0.5,
  boosterMassKg: 270,
  peakTurnRateRadPerS: 0.7,
  cornerSpeedMps: 200,
  stallSpeedMps: 75,
  highSpeedFalloffExp: 0.6,
  minAuthority: 0.12,
  maxLateralAccelMps2: 98.1,
  rateResponseS: 0.25,
  peakRollRateRadPerS: 1.8,
});

export type MissileParams = typeof TOMAHAWK;
