/** Authored civilian valleys, in Distance Run metres. See civilian-scenery.md. */
import type { SandboxWorld } from '@/sim/world';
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
        model: (i + side) % 3 === 0 ? 'SlateHouse' : 'ClayHouse',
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
        buildings.push({ x, z, model: 'GrainStore', yaw: Math.PI / 2 });
      }
    }
  }
  return buildings;
}

export function plotSurfaces(p: Plot, world: SandboxWorld) {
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
        halfWidth: Math.min(8, 4 + (416 - Math.abs(t)) / 16),
      };
    }),
  );
  const cross = lanes[p.kind].map((t) =>
    strip(
      [-150, -102, -82, 82, 102, 150].map((dx) => ({
        x: curve(p, t) + dx,
        z: p.z + t,
        yaw: Math.PI / 2,
        halfWidth: Math.abs(dx) > 90 ? 22 : 5,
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
  return [highway, ...cross, ...ends];
}
