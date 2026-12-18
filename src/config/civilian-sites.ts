/** Shared authored building placement and collision boxes. See civilian-scenery.md. */
export interface Plot {
  x: number;
  z: number;
  kind: 'wind' | 'village' | 'farm';
  bend: number;
}

export const civilianPlots: readonly Plot[] = [
  { x: -300, z: 7900, kind: 'village', bend: 36 },
  { x: 900, z: 9850, kind: 'wind', bend: -62 },
  { x: -650, z: 9450, kind: 'farm', bend: -44 },
  { x: 160, z: 6800, kind: 'village', bend: 64 },
  { x: -120, z: 5800, kind: 'wind', bend: -48 },
  { x: 310, z: 4850, kind: 'farm', bend: 52 },
  { x: -2850, z: 6650, kind: 'village', bend: -30 },
  { x: 2850, z: 7100, kind: 'wind', bend: 56 },
  { x: 80, z: 3200, kind: 'wind', bend: 69 },
  { x: -2810, z: 5000, kind: 'farm', bend: -46 },
  { x: -2820, z: 3750, kind: 'farm', bend: 52 },
  { x: -2880, z: 2510, kind: 'wind', bend: 49 },
  { x: 2850, z: 5600, kind: 'village', bend: -40 },
  { x: 3200, z: 4150, kind: 'farm', bend: 50 },
  { x: -285, z: 1500, kind: 'wind', bend: -37 },
  { x: -2920, z: 1100, kind: 'village', bend: 45 },
  { x: 2900, z: 2700, kind: 'farm', bend: -42 },
  { x: 2880, z: 1450, kind: 'village', bend: 36 },
  { x: -2870, z: -200, kind: 'village', bend: -48 },
  { x: 2810, z: 160, kind: 'wind', bend: 44 },
  { x: -2950, z: -1500, kind: 'wind', bend: 44 },
  { x: -2490, z: -2750, kind: 'farm', bend: 42 },
  { x: 2840, z: -1190, kind: 'farm', bend: 35 },
  { x: 2310, z: -2320, kind: 'village', bend: -46 },
];

export const curve = (p: Plot, t: number) => p.x + p.bend * Math.sin(t / 116);
export const heading = (p: Plot, t: number) => Math.atan((p.bend * Math.cos(t / 116)) / 116);
export const lanes = { village: [-134, 134], farm: [-182, 146], wind: [-162, 192] };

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

export const STRUCTURE_BOXES: Readonly<Record<string, readonly [number, number, number]>> = {
  Barn: [22, 12, 14],
  ClayHouse: [18, 13, 12],
  ClockTower: [12, 39, 10],
  Cottage: [12, 10, 10],
  Farmhouse: [20, 13, 12],
  GrainStore: [20, 17, 16],
  Manor: [18, 17, 12],
  Shop: [14, 13, 12],
  SlateHouse: [14, 13, 12],
  Turbine: [6, 88, 6],
};
