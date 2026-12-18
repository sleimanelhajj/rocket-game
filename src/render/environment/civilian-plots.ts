/** Authored civilian valleys, in Distance Run metres. See civilian-scenery.md. */
import type { Ornament } from '@/config/village-dressing';
export type { Ornament };
import { createRng } from '@/core';
import { onCourseSite } from '@/sim/world/target-course';
import { sampleField, woodlandCover } from './terrain-countryside';
import type { IslandWorld } from '@/sim/world';
import { roadGeometry } from './road-surface';

import { civilianPlots, plotBuildings, curve, heading, lanes, type Plot } from '@/config/civilian-sites';
export { civilianPlots, plotBuildings };

// Limit each grass/rock candidate to the few districts in its kilometre band.
const bands = new Map<number, Plot[]>();
for (const plot of civilianPlots) {
  for (let b = Math.floor((plot.z - 480) / 1000); b <= Math.floor((plot.z + 480) / 1000); b++) {
    const entries = bands.get(b) ?? [];
    entries.push(plot);
    bands.set(b, entries);
  }
}

export function onCivilianSite(x: number, z: number) {
  const candidates = bands.get(Math.floor(z / 1000));
  if (!candidates) return false;
  for (const p of candidates) {
    const t = z - p.z;
    if (Math.abs(t) > 480 || Math.abs(x - p.x) > 245) continue;
    const offset = Math.abs(x - curve(p, t));
    if (offset < 24 || (Math.abs(t) < 216 && offset < 56)) return true;
    for (const lane of lanes[p.kind]) {
      if (Math.abs(t - lane) < 32 && Math.abs(x - curve(p, lane)) < 164) return true;
    }
  }
  return false;
}

export function plotSurfaces(p: Plot, world: IslandWorld) {
  const { groundHeightAt } = world;
  const terrain = { cellSizeM: world.heightfield.cellSizeM, groundHeightAt };
  function strip(points: { x: number; z: number; yaw: number; halfWidth: number }[]) {
    let length = 0;
    const rows = points.map(({ x, z, yaw, halfWidth }, i) => {
      const prev = points[i - 1];
      if (prev) length += Math.hypot(x - prev.x, z - prev.z);
      const dx = Math.cos(yaw) * halfWidth,
        dz = -Math.sin(yaw) * halfWidth;
      return {
        x,
        z,
        yaw,
        halfWidth,
        y: groundHeightAt(x, z),
        pitch: 0,
        distance: length,
        leftY: groundHeightAt(x - dx, z - dz),
        rightY: groundHeightAt(x + dx, z + dz),
      };
    });
    return roadGeometry({ ...p, y: 0 }, { rows, length, terrain });
  }
  const highway = strip(
    Array.from({ length: 53 }, (_, i) => {
      const t = (i - 26) * 16;
      return {
        x: curve(p, t),
        z: p.z + t,
        yaw: heading(p, t),
        halfWidth: Math.min(5.5, 3.3 + (416 - Math.abs(t)) / 24),
      };
    }),
  );
  const cross = lanes[p.kind].map((t) =>
    strip(
      [-149, -137, -112, -91, -65, 0, 79, 102, 124, 145, 151].map((dx) => ({
        x: curve(p, t) + dx,
        z: p.z + t + Math.sin(dx / 27) * 3.5,
        yaw: Math.PI / 2,
        halfWidth: Math.abs(dx) > 147 ? 7 : Math.abs(dx) > 100 ? 17 : 3.4,
      })),
    ),
  );
  const ends = [-1, 1].map((side) =>
    strip(
      [408, 424, 436, 448, 458, 464]
        .map((d, i) => {
          const t = side * d;
          return { x: curve(p, t), z: p.z + t, yaw: heading(p, t), halfWidth: [5, 5, 12, 14, 11, 4][i]! };
        })
        .sort((a, b) => a.z - b.z),
    ),
  );
  const drives = plotBuildings(p)
    .filter((b) => Math.abs(b.x - curve(p, b.z - p.z)) < 50)
    .map((b) => {
      const length = Math.abs(b.x - curve(p, b.z - p.z)) * Math.cos(heading(p, b.z - p.z));
      return strip(
        [4, 8, length - 7, length - 2].map((d, i) => ({
          x: b.x + Math.sin(b.yaw) * d,
          z: b.z + Math.cos(b.yaw) * d,
          yaw: b.yaw,
          halfWidth: [3.9, 2.5, 1.85, 3.2][i]!,
        })),
      );
    });
  return [highway, ...cross, ...ends, ...drives];
}

export { dressVillage } from '@/config/village-dressing';

export function fieldHedges(p: Plot, world: IslandWorld) {
  const rng = createRng((p.z << 6) + p.x);
  const plants: Ornament[] = [];
  for (let i = -340; i < 340; i += 4.7)
    for (let j = -450; j < 450; j += 4.7) {
      const x = p.x + i + rng.range(-0.95, 0.95),
        z = p.z + j + rng.range(-0.95, 0.95);
      const { edgeM, crop } = sampleField(x, z);
      if (edgeM > 2.3 || crop < 0.32 || woodlandCover(x, z) > 0.38 || onCivilianSite(x, z)) continue;
      const h = world.groundHeightAt(x, z);
      if (
        h < 12 ||
        h > 285 ||
        Math.hypot(world.groundHeightAt(x + 4, z) - h, world.groundHeightAt(x, z + 4) - h) > 1.42 ||
        onCourseSite(world.targets!, x, z) ||
        world.roadClearance?.(x, z)
      )
        continue;
      const model = rng.next() < 0.04 ? 'Tree_Broadleaf_E_Far' : rng.next() > 0.5 ? 'Bush_A' : 'Bush_B';
      plants.push({
        model,
        x,
        z,
        yaw: rng.range(0, 6.28),
        scale: model.startsWith('Tree') ? rng.range(0.52, 0.9) : rng.range(1.43, 2.37),
      });
    }
  return plants;
}
