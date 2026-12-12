/**
 * UDN detail-normal blend (CPU mirror of the terrain shader). Spec: docs/specs/terrain-material.md §2.8.
 * Planar world UVs: texture U = +X, V = +Z, so a tangent-space normal (tx, ty, tz) adds (tx, 0, ty).
 */
export type Vec3 = readonly [number, number, number];

/**
 * @param n unit geometric normal (world)
 * @param t tangent-space detail normal, unpacked to [-1, 1] (OpenGL convention)
 * @param strength scale of t.xy
 */
export function blendDetailNormal(n: Vec3, t: Vec3, strength: number): [number, number, number] {
  const x = n[0] + t[0] * strength;
  const y = n[1];
  const z = n[2] + t[1] * strength;
  const len = Math.hypot(x, y, z) || 1;
  return [x / len, y / len, z / len];
}
