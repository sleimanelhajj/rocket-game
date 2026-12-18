/** Fixed authored contact boxes, independent of scene assets and quality. See civilian-scenery.md. */
import { civilianPlots, plotBuildings, STRUCTURE_BOXES } from '@/config/civilian-sites';
import { citySites, CITY_BOXES } from '@/config/city-sites';
import type { CourseTarget } from '@/config/target-course';
import { buildingKey, RUBBLE_HEIGHT, type DamageMap } from './building-damage';
import { boxEntry } from './target-course';
import type { WorldQuery } from './types';
type Point = { x: number; y: number; z: number };
const VILLAGE_RADIUS = 300;

export function createStructureContact(
  world: WorldQuery & {
    readonly source?: string;
    readonly targets?: readonly CourseTarget[];
    readonly damage?: DamageMap;
    readonly wrecks?: readonly CourseTarget[];
  },
) {
  if (world.source !== 'authored' || world.halfExtent < 20000) return () => Infinity;
  function damagedBox(x: number, z: number, box: readonly [number, number, number]) {
    return world.damage?.get(buildingKey(x, z))?.full ? ([box[0], RUBBLE_HEIGHT, box[2]] as const) : box;
  }
  const districts = civilianPlots.map((plot) => {
    const buildings = plotBuildings(plot).flatMap(({ x, z, yaw, model }) => {
      const box = STRUCTURE_BOXES[model];
      if (!box) return [];
      return [
        {
          x,
          z,
          y: world.groundHeightAt(x, z),
          c: Math.cos(yaw),
          s: Math.sin(yaw),
          box: damagedBox(x, z, box),
        },
      ];
    });
    return { plot: { x: plot.x, z: plot.z }, buildings, radius: VILLAGE_RADIUS };
  });
  for (const plot of citySites(world)) {
    const buildings = plot.objects.map(({ x, y, z, yaw, model }) => ({
      x,
      y,
      z,
      c: Math.cos(yaw),
      s: Math.sin(yaw),
      box:
        model === 'Apartments' && world.wrecks?.some((t) => t.x === x && t.z === z)
          ? ([32, 1.8, 22] as const)
          : damagedBox(x, z, CITY_BOXES[model]!),
    }));
    districts.push({ plot: { x: plot.x, z: plot.z }, buildings, radius: plot.radius });
  }
  return (a: Point, b: Point) => {
    let first = Infinity;
    const minX = Math.min(a.x, b.x),
      maxX = Math.max(a.x, b.x);
    const minZ = Math.min(a.z, b.z),
      maxZ = Math.max(a.z, b.z);
    for (const { plot, buildings, radius } of districts) {
      if (
        plot.x < minX - radius ||
        plot.x > maxX + radius ||
        plot.z < minZ - radius ||
        plot.z > maxZ + radius
      )
        continue;
      for (const { x, y, z, c, s, box } of buildings) {
        if (Math.min(a.y, b.y) > y + box[1] || Math.max(a.y, b.y) < y) continue;
        const ax = a.x - x,
          az = a.z - z,
          bx = b.x - x,
          bz = b.z - z;
        const entry = boxEntry(
          ax * c - az * s,
          a.y - y,
          ax * s + az * c,
          bx * c - bz * s,
          b.y - y,
          bx * s + bz * c,
          ...box,
        );
        first = Math.min(first, entry);
      }
    }
    return first;
  };
}
