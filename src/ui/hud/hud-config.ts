/** HUD thresholds and physical unit conversions. Spec: docs/specs/hud.md §3 */

export const LOW_FUEL_FRACTION = 0.2;
export const CRITICAL_FUEL_FRACTION = 0.05;
/** |g| at or above which the g readout turns to warning tone. */
export const HIGH_G_WARNING = 9;

/** Physical constants (not tuning). */
export const MPS_TO_KMH = 3.6;
export const MPS_TO_MPH = 2.2369363;
export const M_TO_FT = 3.2808399;

export const PHASE_LABELS: Readonly<Record<string, string>> = Object.freeze({
  prelaunch: 'READY',
  launch: 'LAUNCH',
  boost: 'BOOST',
  cruise: 'CRUISE',
  coast: 'COAST',
  crashed: 'IMPACT',
});
