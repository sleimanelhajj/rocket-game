/** Authored campaign districts. See docs/specs/city-sites.md. */
import type { WorldQuery } from '@/sim/world/types';
import type { CourseTarget } from './target-course';

export const CITY_BOXES: Readonly<Record<string, readonly [number, number, number]>> = {
  Crown: [32, 124, 26],
  Pinnacle: [30, 180, 28],
  Tower: [26, 72, 26],
  Offices: [32, 38, 24],
  Apartments: [32, 23, 22],
  Shops: [28, 11, 20],
  Depot: [38, 12, 28],
  ParkedCar: [1.9, 1.5, 4.4],
  StreetLight: [0.4, 6, 1.5],
};
export interface CitySite {
  readonly name: string;
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly objects: readonly { model: string; x: number; y: number; z: number; yaw: number }[];
  readonly roads: readonly { x: number; z: number; width: number; depth: number; plaza?: true }[];
  readonly walkers: readonly { x: number; z: number; dx: number; dz: number }[];
}

const buildings: Readonly<Record<string, string>> = {
  D: 'Depot',
  S: 'Shops',
  A: 'Apartments',
  O: 'Offices',
  T: 'Tower',
  C: 'Crown',
  P: 'Pinnacle',
};
// Read north to south, two lots per block face. Dots reserve yards, the plaza and its approach.
const plans = new Map([
  [16, ['DD..A.DD', 'D.SOA.S.', '..DTO.SD', 'DSO..S..', '..S..SDD', 'DD..A..D', 'D.AS..D.', '..DD...D']],
  [18, ['.AASSAAD', 'DAAAAOA.', 'ASOTTOAA', 'AAO..SAS', 'SAS..OAS', 'AAAS..AA', '.SAA..SA', 'DD.AA..D']],
  [22, ['DAAOOAAD', 'DSOTOOAS', 'AOTTTTOA', 'STO..OTS', 'AOS..STA', 'AATO..OA', 'SAOO..AS', 'DDAS...D']],
  [25, ['DD..AADD', 'D.SOOA.D', 'A.SOTO.D', 'DAO..SDD', 'D.S..OAS', 'D..SA.AS', 'DA..S.DD', '.D..AAD.']],
  [27, ['AAAOTAA.', 'DSOTOAAS', 'AAOTTTOS', 'SAT..OOA', 'STO..SAS', 'AA..OTAA', 'DS..AOAD', 'D..SAS.D']],
]);
// Standalone districts use island coordinates. Their seeds never enter the objective list.
export const CIVIC_CENTRES = [
  { name: 'Westburn', id: 101, x: -1450, z: 24900 },
  { name: 'Eastbank', id: 102, x: 1900, z: 25300 },
  { name: 'Lochside', id: 103, x: -1100, z: 20250 },
  { name: 'Bracken', id: 104, x: 1150, z: 15000 },
  { name: 'Northgate', id: 105, x: -1100, z: 9250 },
  { name: 'Stonecross', id: 106, x: 1120, z: 1600 },
] as const;
export const CITY_FOOTPRINT = [448, 400] as const;
export const CITY_PLAZA = { width: 104, depth: 88 } as const;
export const CITY_BLOCKS = [-3.5, -2.5, -1.5, -0.5, 0.5, 1.5, 2.5, 3.5];
export const CITY_LOT_X = CITY_BLOCKS.flatMap((i) => [108 * i - 22, 108 * i + 22]);
export const CITY_LOT_Z = CITY_BLOCKS.flatMap((i) => [96 * i - 20, 96 * i + 20]);

// Concentrate tall offices around two business districts. Leave a wide fan
// south of the campaign plazas for the existing routes into all three goals.
function newLot(id: number, dx: number, dz: number, row: number, col: number) {
  if (hasCity(id) && dz > 180 && Math.abs(dx) < 200) return;
  if (Math.abs(dx) < 54 && Math.abs(dz) < 44) return;
  const side = id % 2 ? 1 : -1;
  const distance = Math.min(
    Math.hypot(dx - side * 248, dz + 96 * ((id % 3) - 1)),
    Math.hypot(dx + side * 140, dz + 240),
  );
  const residential = id % 3 === 0;
  const choices =
    distance < 95 ? 'PCTCPTTO' : distance < 185 ? 'OTACTTO.S' : residential ? 'AASA.OAS.AOT' : 'SD.OAA.DOST';
  const seed = Math.floor(1e6 * Math.abs(Math.sin(id * 53 + row * 17 + col * 37)));
  return buildings[choices[seed % choices.length]!];
}
export function hasCity(id: number) {
  return plans.has(id);
}

function layOut(t: Pick<CourseTarget, 'id' | 'name' | 'x' | 'z'>, world: WorldQuery): CitySite {
  const objects: CitySite['objects'][number][] = [];
  const roads: CitySite['roads'][number][] = [];
  const walkers: CitySite['walkers'][number][] = [];
  const put = (model: string, dx: number, dz: number, yaw: number) => {
    const x = t.x + dx,
      z = t.z + dz;
    objects.push({ model, x, y: world.groundHeightAt(x, z), z, yaw });
  };
  for (const [i, dz] of CITY_LOT_Z.entries()) {
    for (const [j, dx] of CITY_LOT_X.entries()) {
      const tile = plans.get(t.id)?.[i - 4]?.[j - 4];
      const model = tile === undefined ? newLot(t.id, dx, dz, i, j) : buildings[tile];
      if (model) put(model, dx, dz, i % 2 ? 0 : Math.PI);
    }
  }
  for (let i = -4; i <= 4; i++) {
    roads.push(
      { x: t.x + 108 * i, z: t.z, width: i ? 16 : 22, depth: 784 },
      { x: t.x, z: t.z + 96 * i, width: 880, depth: 16 },
    );
  }
  roads.push({ x: t.x, z: t.z, ...CITY_PLAZA, plaza: true });
  for (const dz of [-192, -96, 0, 96, 192]) {
    for (const dx of [-162, -54, 54, 162]) {
      const side = dz > 0 ? -1 : 1;
      // Keep the inner kerbs beside the plaza open for the central objective.
      if (!dz && Math.abs(dx) === 54) continue;
      put('StreetLight', dx - 29, dz + side * 9, 0);
      put('StreetLight', dx + 29, dz + side * 9, 0);
      const slot = (t.id + dx / 54 + dz / 96 + 8) % 4;
      if (slot) put('ParkedCar', dx + (slot - 2) * 12, dz + side * 6, (side * Math.PI) / 2);
      walkers.push({ x: t.x + dx - 33, z: t.z + dz + side * 11, dx: 66, dz: 0 });
    }
  }
  return { name: t.name.split(' ')[0] ?? t.name, x: t.x, z: t.z, radius: 600, objects, roads, walkers };
}

type CityWorld = WorldQuery & {
  source?: string;
  targets?: readonly CourseTarget[];
  cities?: readonly CitySite[];
};
export function citySites(world: CityWorld): readonly CitySite[] {
  if (world.source !== 'authored' || world.halfExtent < 30000) return [];
  // The full set survives shallow run copies with filtered or empty target lists.
  if (world.cities) return world.cities;
  const districts = world.targets?.filter((t) => hasCity(t.id)).map((t) => layOut(t, world)) ?? [];
  if (districts.length) for (const centre of CIVIC_CENTRES) districts.push(layOut(centre, world));
  return districts;
}
