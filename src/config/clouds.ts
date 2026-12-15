/** Sky-dome clouds (three SkyMesh cloud layer). Spec: docs/specs/atmosphere.md §2.6 — keep in sync. */
import type { ViewDistance } from './graphics';

export interface CloudLook {
  /** 0 = clear sky (the shader skips the cloud branch). */
  readonly coverage: number;
  readonly density: number;
  readonly scale: number;
  readonly speed: number;
  readonly elevation: number;
}

export interface CloudsConfig {
  readonly on: CloudLook;
  /** Richer sky for the longest view distance (ultra preset): more, denser, larger clouds. */
  readonly rich: CloudLook;
}

export const CLOUDS_CONFIG: CloudsConfig = Object.freeze({
  on: { coverage: 0.44, density: 0.6, scale: 0.00085, speed: -0.000011, elevation: 0.49 },
  rich: { coverage: 0.48, density: 0.75, scale: 0.00079, speed: -0.000011, elevation: 0.45 },
});

/** Uniform values for the player's clouds option; off = coverage 0 (no cost beyond one branch). */
export function cloudLookFor(
  enabled: boolean,
  viewDistance: ViewDistance = 'medium',
  cfg: CloudsConfig = CLOUDS_CONFIG,
): CloudLook {
  const look = viewDistance === 'max' ? cfg.rich : cfg.on;
  return enabled ? look : { ...look, coverage: 0, density: 0 };
}
