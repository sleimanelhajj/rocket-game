import { DEG2RAD } from '@/core/math';

export interface Direction3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** Unit vector pointing towards the sun. Azimuth is measured from +Z towards +X. */
export function sunDirection(elevationDeg: number, azimuthDeg: number): Direction3 {
  const el = elevationDeg * DEG2RAD;
  const az = azimuthDeg * DEG2RAD;
  return { x: Math.cos(el) * Math.sin(az), y: Math.sin(el), z: Math.cos(el) * Math.cos(az) };
}
