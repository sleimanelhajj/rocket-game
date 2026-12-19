/** Horizontal island scale for Distance Run. Spec: island-environment.md §2.3. */
import { lerp } from '@/core/math';
import { smoothstep, sampleHeight, type Heightfield } from './heightfield';
import { settleTerrain } from './settled-terrain';
import { distanceRelief } from './distance-relief';
import type { IslandWorld } from './island-world';
import { prepareTargets } from './target-course';
import { citySites, type CitySite } from '@/config/city-sites';
import { buildRoute, nearRoad } from './course-roads';

function connectCities(world: IslandWorld, cities: readonly CitySite[]) {
  const terrain = { cellSizeM: world.heightfield.cellSizeM, groundHeightAt: world.groundHeightAt };
  return cities.map((city) => {
    const links: ReturnType<typeof buildRoute>[] = [];
    function connect(x: number, z: number, dx: number, dz: number, bend = 0, inset = 0, crest = 0.5) {
      const offset = (t: number) =>
        z +
        dz * (dx ? smoothstep(0, 1, t) : t) +
        bend * (t < crest ? smoothstep(0, crest, t) : 1 - smoothstep(crest, 1, t));
      const steps = Math.ceil(Math.hypot(dx, dz) / 16);
      const points = Array.from({ length: steps + 1 }, (_, i) => {
        const t = i / steps;
        return { x: x + t * dx, z: offset(t), halfWidth: dx ? 12 : 10 };
      });
      // Grade between the grid vertices just outside each kerb. The inner
      // triangles stay coplanar across the lane, then blend into the hillside.
      const { cellSizeM: cell, halfExtentM: half, verticesPerSide: n, heights } = world.heightfield;
      const start = world.groundHeightAt(x, z),
        end = world.groundHeightAt(x + dx, z + dz);
      const along = dx ? x : z,
        run = dx || dz;
      const lo = Math.ceil((half + Math.min(along, along + run)) / cell);
      const hi = Math.floor((half + Math.max(along, along + run) - inset) / cell);
      for (let i = lo; lo < hi && i <= hi; i++) {
        const t = (i - lo) / (hi - lo);
        const lateral = dx ? offset((i * cell - half - x) / dx) : x;
        const y = dx ? lerp(start, end, t) : lerp(end, start, t);
        const radius = Math.ceil(180 / cell);
        const centre = Math.round((half + lateral) / cell);
        for (let j = centre - radius; j <= centre + radius; j++) {
          const index = dx ? j * n + i : i * n + j;
          const gap = Math.abs(j * cell - half - lateral);
          heights[index] = lerp(y, heights[index]!, smoothstep(75, 135, gap));
        }
      }
      links.push(buildRoute(points, world.groundHeightAt, terrain));
    }
    const north = cities.filter((c) => c.x === city.x && c.z < city.z).sort((a, b) => b.z - a.z)[0];
    if (north) connect(city.x, city.z - 392, 0, north.z - city.z + 784);
    if (city.name === 'Westburn') connect(city.x + 656, city.z, 1788, -500, 125);
    if (city.name === 'Northgate') connect(city.x + 656, city.z, 1788, -300, -432, 0, 0.35);
    // Finish the grade west of the extended runway. The remaining link follows the level apron.
    if (city.name === 'Dunrock') connect(city.x + 656, city.z, 609, -538, -65, 300);
    if (city.name === 'Kilbrae') connect(city.x + 656, city.z, 609, -116, -105, 110);
    if (city.name === 'Lochside') {
      const east = cities.find((c) => c.name === 'Bracken')!;
      connect(city.x + 656, city.z, east.x - city.x - 1312, east.z - city.z, -115);
    }
    return { ...city, links };
  });
}

export const HORIZONTAL_SCALE = 4;

/** Share the erosion and depth data while keeping the base heightfield immutable. */
export function createDistanceWorld(
  world: IslandWorld,
  heights = distanceRelief(world, HORIZONTAL_SCALE),
): IslandWorld & { readonly cities: readonly CitySite[] } {
  const pad = world.launchPad;
  const halfExtent = world.halfExtent * HORIZONTAL_SCALE;
  const heightfield: Heightfield = {
    ...world.heightfield,
    heights,
    interpolation: 'triangles',
    halfExtentM: halfExtent,
    cellSizeM: world.heightfield.cellSizeM * HORIZONTAL_SCALE,
  };
  const course: IslandWorld = {
    ...world,
    halfExtent,
    heightfield,
    launchPad: { ...pad, x: pad.x * HORIZONTAL_SCALE, z: pad.z * HORIZONTAL_SCALE },
    groundHeightAt: (x, z) => sampleHeight(heightfield, x, z),
  };
  const prepared = { ...course, targets: prepareTargets(course) };
  const cities = connectCities(prepared, citySites(prepared));
  const contactVertices = settleTerrain(prepared, cities);
  const routes = cities.flatMap((city) => city.links);
  return {
    ...prepared,
    heightfield: { ...heightfield, contactVertices },
    cities,
    roadClearance: (x: number, z: number) =>
      (Math.abs(x) <= 204 && Math.abs(z - course.launchPad.z + 812) <= 160) ||
      routes.some((r) => nearRoad(r, x, z)) ||
      !!world.roadClearance?.(x, z),
  };
}
