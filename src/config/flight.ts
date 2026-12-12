/**
 * Global flight-model constants. Spec: docs/specs/flight-model.md §3
 */
export const GRAVITY_MPS2 = 9.81;
export const AIR_DENSITY_SEA_LEVEL_KG_M3 = 1.225;
/** Exponential atmosphere scale height, measured above sea level. */
export const AIR_DENSITY_SCALE_HEIGHT_M = 4000;
/** Below this speed the velocity direction (and AoA) is treated as undefined. */
export const MIN_DIRECTIONAL_SPEED_MPS = 0.01;
/** Max spacing of samples in the swept surface-collision test. */
export const COLLISION_STEP_M = 2;
/** Bisection iterations used to refine the surface contact point. */
export const COLLISION_BISECT_ITERATIONS = 6;
