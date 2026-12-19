import type { TreeStrike } from './building-damage';
import type { WorldQuery } from './types';

type Ground = Pick<WorldQuery, 'groundHeightAt' | 'seaLevel'>;
export type Crater = { x: number; z: number; radius: number; depth: number };

// The same validated, migrated impact records power tree damage and deformation.
export function cratersFor(world: Ground, strikes: readonly TreeStrike[]): Crater[] {
  const bowls: Crater[] = [];
  for (let i = strikes.length - 1; i >= 0 && bowls.length < 64; i--) {
    const { x, y, z, radius: reach, terrainContact } = strikes[i]!;
    if (terrainContact === false) continue;
    const ground = world.groundHeightAt(x, z);
    if (ground <= world.seaLevel || y > ground + 0.5) continue;
    const radius = reach * 0.45;
    bowls.push({ x, z, radius, depth: Math.min(32, 0.28 * radius) });
  }
  return bowls.reverse();
}

export function bowlDepth(c: Crater, x: number, z: number) {
  const t = 1 - ((x - c.x) ** 2 + (z - c.z) ** 2) / (c.radius * c.radius);
  return t > 0 ? c.depth * t * t : 0;
}

export function craterGround(world: Ground, strikes: readonly TreeStrike[]) {
  const bowls = cratersFor(world, strikes);
  if (!bowls.length) return world.groundHeightAt;
  return (x: number, z: number) => {
    let depth = 0;
    for (const c of bowls) depth = Math.max(depth, bowlDepth(c, x, z));
    return world.groundHeightAt(x, z) - depth;
  };
}
