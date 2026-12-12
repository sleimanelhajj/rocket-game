/**
 * Missile/launcher visuals: the Blender GLB models, plus the dimensions of the code-built placeholder
 * used as a fallback when the GLBs fail to load. Spec: docs/specs/missile-view.md
 */
export const MISSILE_VISUALS = Object.freeze({
  lengthM: 5.56,
  bodyRadiusM: 0.26,
  noseLengthM: 0.78,
  finSpanM: 0.36,
  finChordM: 0.54,
  finCount: 4,
  radialSegments: 12,
});

export const LAUNCHER_VISUALS = Object.freeze({
  baseSizeM: { x: 3, y: 1.2, z: 4 },
  railLengthM: 4.5,
  railWidthM: 0.35,
});

/** GLB models (paths relative to the app base URL) and the nodes each must contain. */
export const VEHICLE_MODELS = Object.freeze({
  missile: Object.freeze({
    url: 'assets/models/tomahawk.glb',
    requiredNodes: Object.freeze([
      'nose', 'body', 'tailcone', 'nozzle', 'wings', 'fins', 'intake', 'booster', 'socket_exhaust', 'socket_booster',
    ] as const),
    /** Turbofan exit (cruise). */
    exhaustSocket: 'socket_exhaust',
    /** Solid booster nozzle exit (boost). */
    boosterSocket: 'socket_booster',
    /** Mesh hidden at burnout (a copy tumbles away). */
    boosterNode: 'booster',
  }),
  launcher: Object.freeze({
    url: 'assets/models/launcher-01.glb',
    requiredNodes: Object.freeze(['chassis', 'wheels', 'turntable', 'rail', 'socket_rail'] as const),
    railSocket: 'socket_rail',
  }),
});

export type VehicleModelsConfig = typeof VEHICLE_MODELS;
