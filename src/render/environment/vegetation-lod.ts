/** Full model vs stand-in per instance. Spec: docs/specs/vegetation.md §3.1. Pure. */
export function splitByDistance<T extends { readonly x: number; readonly z: number }>(
  instances: readonly T[],
  focusX: number,
  focusZ: number,
  lodDistanceM: number,
): { near: T[]; far: T[] } {
  const near: T[] = [];
  const far: T[] = [];
  const d2 = lodDistanceM * lodDistanceM;
  for (const p of instances) {
    const dx = p.x - focusX;
    const dz = p.z - focusZ;
    (lodDistanceM > 0 && dx * dx + dz * dz <= d2 ? near : far).push(p);
  }
  return { near, far };
}
