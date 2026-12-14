/**
 * Sandbox environment tuning values.
 * Spec: docs/specs/environment-sandbox.md (§3 Parameters) — keep in sync.
 */

export interface NoiseConfig {
  readonly octaves: number;
  readonly baseWavelengthM: number;
  readonly persistence: number;
  readonly lacunarity: number;
}

export interface IslandConfig {
  readonly innerRadiusM: number;
  readonly outerRadiusM: number;
  readonly coastNoiseAmp: number;
  readonly coastWavelengthM: number;
}

export interface LaunchPadConfig {
  readonly centerX: number;
  readonly centerZ: number;
  readonly flatRadiusM: number;
  readonly blendM: number;
  readonly heightM: number;
  readonly markerRadiusM: number;
  readonly markerLiftM: number;
}

export interface TerrainStyleConfig {
  readonly sandMaxM: number;
  readonly rockSlopeNy: number;
  readonly rockMinM: number;
  readonly snowMinM: number;
  readonly colorJitter: number;
}

export interface LightingConfig {
  readonly sunElevationDeg: number;
  readonly sunAzimuthDeg: number;
  readonly sunIntensity: number;
  readonly hemiIntensity: number;
  readonly shadowHalfSizeM: number;
  /** Distance of the directional light from the focus point (shadow camera placement). */
  readonly sunDistanceM: number;
  /** Clearance above terrain, pad and sea for objects that receive sun shadows. */
  readonly shadowReceiverMarginM: number;
  readonly shadowBias: number;
  readonly shadowNormalBiasM: number;
}

export interface SkyConfig {
  /** SkyMesh box size; it is drawn at the far plane so this only has to enclose the camera. */
  readonly scaleM: number;
  readonly turbidity: number;
  readonly rayleigh: number;
  readonly mieCoefficient: number;
  readonly mieDirectionalG: number;
}

export interface EnvironmentConfig {
  readonly seed: number;
  readonly halfExtentM: number;
  readonly cellsPerSide: number;
  readonly seaLevelM: number;
  readonly seaFloorM: number;
  readonly landBaseM: number;
  readonly hillHeightM: number;
  readonly hillExponent: number;
  /** Stretches fBm around 0.5 before the exponent (fBm alone clusters near 0.5). */
  readonly hillContrast: number;
  readonly noise: NoiseConfig;
  readonly island: IslandConfig;
  readonly launchPad: LaunchPadConfig;
  readonly style: TerrainStyleConfig;
  readonly lighting: LightingConfig;
  readonly fog: { readonly color: number; readonly nearFraction: number };
  readonly water: { readonly planeSizeFactor: number };
  readonly sky: SkyConfig;
}

export const ENVIRONMENT_CONFIG: EnvironmentConfig = {
  seed: 20261209,
  halfExtentM: 1000,
  cellsPerSide: 200,
  seaLevelM: 0,
  seaFloorM: -30,
  landBaseM: 3,
  hillHeightM: 220,
  hillExponent: 1.6,
  hillContrast: 2.2,
  noise: { octaves: 5, baseWavelengthM: 900, persistence: 0.5, lacunarity: 2.0 },
  island: { innerRadiusM: 480, outerRadiusM: 740, coastNoiseAmp: 0.25, coastWavelengthM: 450 },
  launchPad: {
    centerX: 0,
    centerZ: 0,
    flatRadiusM: 60,
    blendM: 120,
    heightM: 8,
    markerRadiusM: 22,
    markerLiftM: 0.15,
  },
  style: { sandMaxM: 4, rockSlopeNy: 0.78, rockMinM: 480, snowMinM: 620, colorJitter: 0.06 },
  lighting: {
    sunElevationDeg: 28,
    sunAzimuthDeg: 128,
    sunIntensity: 4.1,
    hemiIntensity: 0.82,
    shadowHalfSizeM: 250,
    sunDistanceM: 1500,
    shadowReceiverMarginM: 100,
    shadowBias: -0.000035,
    shadowNormalBiasM: 0.16,
  },
  fog: { color: 0xa9c4dc, nearFraction: 0.35 },
  water: { planeSizeFactor: 2.2 },
  sky: { scaleM: 100000, turbidity: 2.5, rayleigh: 1.2, mieCoefficient: 0.005, mieDirectionalG: 0.8 },
};

export const APRON_SHADOW = { zoom: 4, innerM: 24, outerM: 210 } as const;
