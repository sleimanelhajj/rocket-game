/** Shared course surface. See island-environment.md §2.3 and city-sites.md. */
import type { CitySite } from '@/config/city-sites';
import { civilianPlots } from '@/config/civilian-sites';
import { lerp } from '@/core/math';
import { smoothstep } from './heightfield';
import { footprint } from './target-course';
import type { IslandWorld } from './island-world';

// Two pairs of spurs with staggered saddles. Warp the crest lines so their
// secondary ridges run downhill into the valley instead of forming cones.
function uplift(x: number, z: number) {
  const first = z > 3500;
  const gap = first ? 300 : -285;
  const centre = first ? 5360 : 1920;
  const west = x < gap;
  const peak = first ? (west ? -180 : 600) : west ? -620 : 205;
  const across = x - peak;
  const along = z - centre - 74 * Math.sin(across / 135) - 30 * Math.sin(across / 53);
  const ridge = Math.hypot(across / 790, along / 565);
  if (ridge >= 1) return 0;
  const folds = 1 + 0.09 * Math.sin(x / 48 + along / 117) + 0.06 * Math.sin(x / 21 - z / 34);
  const wall = smoothstep(95, 320, Math.abs(x - gap));
  return (first ? 685 : 845) * wall * folds * (1 - ridge) ** 1.2;
}

/** Relax only the margins of graded land. Hold all triangles underneath roads,
 * buildings and objectives fixed so their stored poses remain valid. */
export function settleTerrain(world: IslandWorld, cities: readonly CitySite[]) {
  if (!cities.length) return;
  const { heights, verticesPerSide: n, cellSizeM: cell, halfExtentM: half } = world.heightfield;
  const margin = 12;
  const distance = new Uint8Array(heights.length).fill(255);
  const queue: number[] = [];
  function reserve(x: number, z: number, w: number, d: number) {
    const left = Math.floor((x - w + half) / cell),
      right = Math.ceil((x + w + half) / cell);
    const top = Math.floor((z - d + half) / cell),
      bottom = Math.ceil((z + d + half) / cell);
    for (let j = top; j <= bottom; j++)
      for (let i = left; i <= right; i++) {
        const k = j * n + i;
        if (distance[k] === 0) continue;
        distance[k] = 0;
        queue.push(k);
      }
  }
  reserve(0, world.launchPad.z - 812, 200, 156);
  for (const city of cities) {
    for (const { dx, dz } of city.blocks ?? []) reserve(city.x + dx, city.z + dz, 62, 56);
    for (const r of city.roads) reserve(r.x, r.z, r.width / 2, r.depth / 2);
  }
  for (const p of civilianPlots) reserve(p.x, p.z, 215, 215);
  const targets = world.targets ?? [];
  const roads = [
    ...cities.flatMap((c) => c.links ?? []),
    ...targets.flatMap((t) => (t.route ? [t.route] : [])),
  ];
  for (const r of roads) for (const p of r.rows) reserve(p.x, p.z, p.halfWidth, p.halfWidth);
  for (const t of targets) {
    // City blocks and moving routes already have their own detailed masks.
    if (t.model === 'Headquarters' || t.city || t.route || t.north < 1000) continue;
    reserve(t.x, t.z, ...footprint(t));
  }
  const firstFree = queue.length;
  const neighbours = [1, -1, n, -n];
  for (let q = 0; q < queue.length; q++) {
    const k = queue[q]!;
    const step = distance[k]! + 1;
    if (step > margin) break;
    for (const offset of neighbours) {
      const i = k + offset;
      if (distance[i] !== 255 || heights[i]! <= world.seaLevel) continue;
      const x = (i % n) * cell - half,
        z = Math.floor(i / n) * cell - half;
      if (z > 9800 || (Math.abs(x) < 700 && z < 400)) continue;
      distance[i] = step;
      queue.push(i);
    }
  }
  // Alternate sweeps so smoothing does not favour one side of a valley.
  const original = Float32Array.from(queue, (k) => heights[k]!);
  for (let pass = 0; pass < 48; pass++) {
    for (let q = firstFree; q < queue.length; q++) {
      const k = queue[pass % 2 ? q : queue.length - 1 - (q - firstFree)]!;
      heights[k] = (heights[k - 1]! + heights[k + 1]! + heights[k - n]! + heights[k + n]!) / 4;
    }
  }
  for (let q = firstFree; q < queue.length; q++) {
    const k = queue[q]!;
    const x = (k % n) * cell - half,
      z = Math.floor(k / n) * cell - half;
    const launch = smoothstep(9360, 9760, z);
    const finale = (1 - smoothstep(700, 1080, Math.abs(x))) * (1 - smoothstep(400, 800, z));
    const fade = Math.max(launch, finale, smoothstep(5, margin, distance[k]!));
    // Round off the grade where a road shoulder meets the hillside.
    let y = heights[k]!;
    if (distance[k]! <= 3) {
      let sum = 0,
        count = 0;
      for (const offset of neighbours)
        if (distance[k + offset]! < distance[k]!) {
          sum += heights[k + offset]!;
          count++;
        }
      if (count) y = lerp(y, sum / count, (4 - distance[k]!) * 0.23);
    }
    heights[k] = lerp(y, original[q]!, fade);
  }
  for (const centre of [5360, 1920])
    for (let z = centre - 680; z <= centre + 680; z += cell)
      for (let x = -1440; x <= 1440; x += cell) {
        const k = ((z + half) / cell) * n + (x + half) / cell;
        heights[k]! += uplift(x, z) * smoothstep(1, 6, distance[k]!);
      }
  // Reuse the distance storage as a persistent, one-byte contact mask.
  // Include village approaches which follow the slope beyond the plots.
  queue.length = firstFree;
  for (const p of civilianPlots) reserve(p.x, p.z, Math.abs(p.bend) + 6, 416);
  for (const t of targets) if (t.north < 1000) reserve(t.x, t.z, ...footprint(t));
  distance.fill(0);
  for (const k of queue) distance[k] = 1;
  return distance;
}
