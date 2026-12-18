/** Shared authored building placement and collision boxes. See civilian-scenery.md. */
export interface Plot {
  x: number;
  z: number;
  kind: 'wind' | 'village' | 'farm';
  bend: number;
}

export const civilianPlots: readonly Plot[] = [
  { x: -400, z: 25260, kind: 'village', bend: 36 },
  { x: 390, z: 25150, kind: 'wind', bend: -62 },
  { x: -450, z: 24150, kind: 'farm', bend: -44 },
  { x: 180, z: 22700, kind: 'village', bend: 64 },
  { x: -305, z: 22075, kind: 'wind', bend: -48 },
  { x: 570, z: 19870, kind: 'farm', bend: 52 },
  { x: -670, z: 17500, kind: 'village', bend: -30 },
  { x: 2605, z: 18265, kind: 'wind', bend: 56 },
  { x: 390, z: 15700, kind: 'wind', bend: 69 },
  { x: -2310, z: 16500, kind: 'farm', bend: -46 },
  { x: -620, z: 12900, kind: 'farm', bend: 52 },
  { x: -4325, z: 12100, kind: 'wind', bend: 49 },
  { x: 615, z: 10620, kind: 'village', bend: -40 },
  { x: 4050, z: 10800, kind: 'farm', bend: 50 },
  { x: -325, z: 8500, kind: 'wind', bend: -37 },
  { x: -5885, z: 7690, kind: 'village', bend: 45 },
  { x: 450, z: 6225, kind: 'farm', bend: -42 },
  { x: 5600, z: 5600, kind: 'village', bend: 36 },
  { x: -280, z: 4050, kind: 'village', bend: -48 },
  { x: 6490, z: 2130, kind: 'wind', bend: 44 },
  { x: 300, z: 950, kind: 'wind', bend: 44 },
  { x: -520, z: -875, kind: 'farm', bend: 42 },
  { x: 7115, z: -1260, kind: 'farm', bend: 35 },
  { x: 365, z: -3400, kind: 'village', bend: -46 },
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
