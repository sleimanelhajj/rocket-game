/** Authored civilian valleys, in Distance Run metres. See civilian-scenery.md. */
import { createRng } from '@/core';
import { onCourseSite } from '@/sim/world/target-course';
import { sampleField, woodlandCover } from './terrain-countryside';
import type { IslandWorld } from '@/sim/world';
import { roadGeometry } from './road-surface';

interface Plot {
  x: number;
  z: number;
  kind: 'wind' | 'village' | 'farm';
  bend: number;
}

export const civilianPlots: readonly Plot[] = [
  { x: -400, z: 51260, kind: 'village', bend: 36 },
  { x: 780, z: 50300, kind: 'wind', bend: -62 },
  { x: -660, z: 49100, kind: 'farm', bend: -44 },
  { x: 360, z: 45400, kind: 'village', bend: 64 },
  { x: -1510, z: 43100, kind: 'wind', bend: -48 },
  { x: 790, z: 40340, kind: 'farm', bend: 52 },
  { x: -1390, z: 35000, kind: 'village', bend: -30 },
  { x: 5110, z: 36580, kind: 'wind', bend: 56 },
  { x: 1240, z: 30940, kind: 'wind', bend: 69 },
  { x: -4620, z: 33000, kind: 'farm', bend: -46 },
  { x: -1240, z: 25700, kind: 'farm', bend: 52 },
  { x: -8650, z: 24200, kind: 'wind', bend: 49 },
  { x: 1230, z: 21240, kind: 'village', bend: -40 },
  { x: 8100, z: 21600, kind: 'farm', bend: 50 },
  { x: -770, z: 17000, kind: 'wind', bend: -37 },
  { x: -11770, z: 15380, kind: 'village', bend: 45 },
  { x: 900, z: 12500, kind: 'farm', bend: -42 },
  { x: 11200, z: 11200, kind: 'village', bend: 36 },
  { x: -560, z: 8100, kind: 'village', bend: -48 },
  { x: 12980, z: 4260, kind: 'wind', bend: 44 },
  { x: 1040, z: 3300, kind: 'wind', bend: 44 },
  { x: -790, z: -1600, kind: 'farm', bend: 42 },
  { x: 14380, z: -2520, kind: 'farm', bend: 35 },
  { x: 730, z: -6800, kind: 'village', bend: -46 },
];

const curve = (p: Plot, t: number) => p.x + p.bend * Math.sin(t / 116);
const heading = (p: Plot, t: number) => Math.atan((p.bend * Math.cos(t / 116)) / 116);
const lanes = { village: [-134, 134], farm: [-182, 146], wind: [-162, 192] };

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

const homes = ['ClayHouse', 'Manor', 'Farmhouse', 'SlateHouse', 'Cottage', 'Farmhouse', 'SlateHouse'];
function house(p: Plot, i: number, side: number) {
  if (i === 0 && side > 0 && p.kind === 'village') return 'Shop';
  if (p.kind === 'farm' && side * i === 2) return 'Barn';
  return homes[Math.abs(i + side * 2 + Math.round(p.x / 11)) % homes.length]!;
}

export function plotBuildings(p: Plot) {
  const buildings: { model: string; x: number; z: number; yaw: number }[] = [];
  for (const side of [-1, 1]) {
    const n = p.kind === 'village' ? 4 : p.kind === 'farm' ? 2 : 1;
    for (let i = -n; i <= n; i++) {
      const t = i * 46 + side * 5;
      if (lanes[p.kind].some((lane) => Math.abs(t - lane) < 20)) continue;
      buildings.push({
        x: curve(p, t) + side * (32 + (i % 2) * 4),
        z: p.z + t,
        model: house(p, i, side),
        yaw: heading(p, t) - (side * Math.PI) / 2,
      });
    }
    for (const t of lanes[p.kind]) {
      const x = curve(p, t) + side * 126,
        z = p.z + t;
      if (p.kind === 'wind') {
        buildings.push({ x, z, model: 'Turbine', yaw: 0 });
        buildings.push({ x, z, model: 'Rotor', yaw: 0 });
      } else if (p.kind === 'village' && t > 0 && side < 0) {
        buildings.push({ x, z, model: 'ClockTower', yaw: 0 });
      } else {
        buildings.push({ x, z, model: side * t > 0 ? 'GrainStore' : 'Barn', yaw: Math.PI / 2 });
      }
    }
  }
  return buildings;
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

export interface Ornament {
  model: string;
  x: number;
  z: number;
  yaw: number;
  scale?: number;
  pitch?: number;
  lift?: number;
  slope?: number;
}

/** Street-facing courtyards, property lines, orchards and lane-side hedges. */
export function dressVillage(p: Plot, world: IslandWorld) {
  const rng = createRng(p.x * 113 + p.z);
  const props: Ornament[] = [];
  const plants: Ornament[] = [];
  function bush(x: number, z: number, size = 1) {
    plants.push({
      model: rng.next() < 0.5 ? 'Bush_A' : 'Bush_B',
      x,
      z,
      yaw: rng.next() * 6.28,
      scale: size * rng.range(0.73, 1.41),
    });
  }
  function tree(x: number, z: number, stature = 1) {
    plants.push({
      model: 'Garden_' + 'BCE'[Math.floor(rng.next() * 3)],
      x,
      z,
      yaw: rng.next() * 6.28,
      scale: stature * rng.range(0.55, 1.04),
    });
  }
  function meadow(x: number, z: number) {
    const species =
      rng.next() > 0.72
        ? rng.next() > 0.5
          ? 'Grass_Daisy'
          : 'Grass_Buttercup'
        : rng.next() > 0.5
          ? 'Grass_C'
          : 'Grass_A';
    for (let i = 0; i < 5; i++)
      plants.push({
        model: species,
        x: x + rng.range(-0.55, 0.55),
        z: z + rng.range(-0.55, 0.55),
        scale: rng.range(0.9, 1.75),
        yaw: rng.range(0, Math.PI * 2),
      });
  }
  const buildings = plotBuildings(p);
  for (const b of buildings) {
    const side = Math.sign(b.x - curve(p, b.z - p.z));
    if (Math.abs(b.x - curve(p, b.z - p.z)) > 50) {
      if (p.kind === 'wind') continue;
      // A shed on the inward edge of the threshing yard.
      const x = b.x - 25 * side,
        z = b.z + side * 12;
      if (Math.abs(world.groundHeightAt(x - 6, z) - world.groundHeightAt(x + 6, z)) < 2.1)
        props.push({ model: 'Shed', x, z, yaw: side > 0 ? Math.PI : 0 });
      for (let i = 0; i < 7; i++) tree(x + rng.range(-11, 11), b.z - side * rng.range(19, 26));
      for (let i = 0; i < 13; i++) {
        const wx = b.x - side * (i * 4 + 4),
          wz = b.z - side * 17;
        const pitch = Math.atan((world.groundHeightAt(wx + 2, wz) - world.groundHeightAt(wx - 2, wz)) / 4);
        props.push({ model: 'GardenWall', x: wx, z: wz, yaw: 0, pitch });
        if (rng.next() < 0.85) bush(wx, wz - side * 1.6, 1.65);
      }
      continue;
    }
    const c = Math.cos(b.yaw),
      s = Math.sin(b.yaw);
    function point(u: number, v: number) {
      return { x: b.x + c * u + s * v, z: b.z - s * u + c * v };
    }
    const depth = rng.range(11.5, 17.4);
    const model = rng.next() < 0.56 ? 'GardenWall' : 'SplitRail';
    const shed = rng.next() < 0.48;
    for (const k of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const a = point(k * (5 + i * 4), depth);
        const rise =
          world.groundHeightAt(a.x + c * 2, a.z - s * 2) - world.groundHeightAt(a.x - c * 2, a.z + s * 2);
        props.push({ ...a, model, yaw: b.yaw, pitch: Math.atan(rise / 4) });
      }
      if (rng.next() > 0.23) {
        // Keep the gable windows open to the street. Plant the smaller
        // fruit trees behind the house and outside the shed footprint.
        const a = point(k * rng.range(5, 10), rng.range(-15, -11));
        tree(a.x, a.z, 0.74);
      }
      for (let i = 0; i < 11; i++) {
        const a = point(k * rng.range(3.7, 15.1), depth - rng.range(0.91, 2.2));
        bush(a.x, a.z, 1.68);
        meadow(a.x, a.z);
      }
      // Hedge returns and divided rear kitchen gardens break up the gaps
      // between houses without encroaching on the adjacent driveways.
      const end = point(k * 16.9, -15.8 + Math.sin(b.z) * 1.8);
      tree(end.x, end.z);
      if (k < 0 && shed) continue;
      for (let i = 0; i < 7; i++) {
        const a = point(k * 15, depth - 2 - 4 * i);
        const rise =
          world.groundHeightAt(a.x + 2 * s, a.z + 2 * c) - world.groundHeightAt(a.x - 2 * s, a.z - 2 * c);
        props.push({ ...a, model, yaw: b.yaw - Math.PI / 2, pitch: Math.atan(rise / 4) });
        const hedge = point(k * 16.4, depth - 2 - 4 * i);
        if (rng.next() < 0.68) bush(hedge.x, hedge.z, 1.52);
        meadow(hedge.x, hedge.z);
      }
      for (let i = 0; i < 13; i++) {
        const verge = point(k * rng.range(3.8, 12), rng.range(7, depth + 3.7));
        meadow(verge.x, verge.z);
      }
      if (rng.next() < 0.7) {
        const a = point(k * 13, depth + 1.8);
        tree(a.x, a.z, 0.82);
      }
    }
    if (shed)
      props.push({
        model: side < 0 ? 'Byre' : 'Shed',
        ...point(-14.5, -5),
        yaw: b.yaw + (Math.cos(b.z) > 0.1 ? 0 : side * Math.PI * 0.5),
      });
  }
  for (const side of [-1, 1]) {
    const end = curve(p, side * 448);
    const z = p.z + side * 448;
    if (
      p.kind !== 'wind' &&
      Math.abs(world.groundHeightAt(end + 6, z) - world.groundHeightAt(end - 6, z)) < 1.5
    )
      props.push({ model: 'Shed', x: end, z, yaw: heading(p, side * 448) + (side > 0 ? Math.PI : 0) });
    for (let i = 0; i < 12; i++) tree(end + rng.range(-15, 15), z + side * rng.range(7, 18));
  }
  for (let t = -388.8; t < 394; t += 2.4) {
    const yaw = heading(p, t);
    if (lanes[p.kind].some((v) => Math.abs(t - v) < 10)) continue;
    const x = curve(p, t),
      z = p.z + t;
    if (Math.abs(t - 48 * Math.round(t / 48)) < 1.18)
      props.push({ model: 'Utility', x: x - 9, z, yaw: yaw - Math.PI / 2 });
    if (p.kind === 'village' && Math.abs(t) < 210 && Math.abs(t - 36 * Math.round(t / 36)) < 1.18)
      props.push({ model: 'Lamp', x: x + 7.4, z, yaw: yaw - Math.PI / 2 });
    for (const k of [-1, 1]) {
      if (
        buildings.some(
          (b) => Math.abs(b.z - z + Math.sin(heading(p, b.z - p.z)) * k * 21) < 5 && Math.sign(b.x - x) === k,
        )
      )
        continue;
      const edge = x + (k * 5.84) / Math.cos(yaw);
      meadow(edge, z);
      if (rng.next() < 0.37) meadow(edge + k * rng.range(1, 3.6), z);
      if (rng.next() < 0.24) bush(edge + k * rng.range(1.45, 3.7), z, 0.92);
    }
    if (Math.abs(t) < 211 && buildings.some((b) => Math.abs(b.z - z) < 22)) continue;
    const side = Math.sin(t * 0.039) > 0 ? 1 : -1;
    if (rng.next() < 0.11) tree(x + side * rng.range(11, 17), z);
    if (rng.next() < 0.76) bush(x + side * rng.range(7, 11), z, 1.54);
  }
  const lane = lanes[p.kind][0]!;
  const bx = curve(p, lane) + 58,
    bz = p.z + lane + Math.sin(58 / 27) * 3.5;
  const slope = (world.groundHeightAt(bx + 3.5, bz) - world.groundHeightAt(bx - 3.5, bz)) / 7;
  props.push({ model: 'Bridge', x: bx, z: bz, yaw: Math.PI / 2, lift: 0.23, slope: -Math.atan(slope) });
  for (const side of [-1, 1])
    for (let i = 0; i < 16; i++) bush(bx + rng.range(-2, 2), bz + side * rng.range(3, 11));
  return { props, plants };
}

/** Follow actual field seams, leaving intermittent gaps for access and sight lines. */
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
