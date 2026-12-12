import type { FocusPoint } from './types';

export const TREE_GRID_SIDE = 4;

/** Full model vs stand-in per instance. Spec: docs/specs/vegetation.md §3.1. Pure. */
export function splitByDistance<T extends FocusPoint>(
  instances: readonly T[],
  focus: FocusPoint,
  lodDistanceM: number,
): { near: T[]; far: T[] } {
  const near: T[] = [];
  const far: T[] = [];
  const d2 = lodDistanceM * lodDistanceM;
  for (const p of instances) {
    const dx = p.x - focus.x;
    const dy = p.y - focus.y;
    const dz = p.z - focus.z;
    (lodDistanceM > 0 && dx * dx + dy * dy + dz * dz <= d2 ? near : far).push(p);
  }
  return { near, far };
}

/** Cells follow the detail radius so draw count stays bounded even at Ultra. */
export function nearTreeBatches<T extends FocusPoint>(trees: readonly T[], focus: FocusPoint, radiusM: number): T[][] {
  const cells = Array.from({ length: TREE_GRID_SIDE ** 2 }, (): T[] => []);
  if (radiusM <= 0) return cells;
  const cellM = (2 * radiusM) / TREE_GRID_SIDE;
  const index = (offset: number) => Math.min(TREE_GRID_SIDE - 1, Math.max(0, Math.floor((offset + radiusM) / cellM)));
  for (const tree of trees) {
    const i = index(tree.x - focus.x) + TREE_GRID_SIDE * index(tree.z - focus.z);
    cells[i]?.push(tree);
  }
  return cells;
}
