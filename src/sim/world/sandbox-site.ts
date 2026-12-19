/** Shared sandbox terrain projection. See docs/specs/sandbox-site.md. */
import { CITY_BOXES, type CitySite } from '@/config/city-sites';
import { LOTS, type SandboxPiece } from '@/config/sandbox-layout';
import { COURSE_PAD_Z, TARGETS, type CourseTarget } from '@/config/target-course';
import type { WorldQuery } from './types';

export function sandboxSite(
  layout: readonly SandboxPiece[],
  world: WorldQuery,
): {
  cities: readonly CitySite[];
  targets: readonly CourseTarget[];
} {
  const centre = LOTS[Math.floor(LOTS.length / 2)]!;
  const objects: CitySite['objects'][number][] = [];
  const targets: CourseTarget[] = [];
  let radius = 0;
  for (const { id, model, x, z } of layout) {
    const y = world.groundHeightAt(x, z);
    const box = CITY_BOXES[model];
    if (box) {
      objects.push({ model, x, y, z, yaw: 0 });
      radius = Math.max(
        radius,
        Math.hypot(Math.abs(x - centre.x) + box[0] / 2, Math.abs(z - centre.z) + box[2] / 2),
      );
    } else {
      const size = TARGETS.find((t) => t.model === model)?.size;
      if (!size) continue;
      const north = COURSE_PAD_Z - z;
      targets.push({
        id,
        name: model,
        model,
        x,
        y,
        z,
        east: x,
        north,
        range: Math.hypot(x, north),
        size,
        reward: 0,
      });
    }
  }
  const cities: CitySite[] = [];
  if (objects.length)
    cities.push({
      name: 'Sandbox',
      x: centre.x,
      z: centre.z,
      radius,
      objects,
      blocks: [],
      roads: [],
      walkers: [],
    });
  return { cities, targets };
}
