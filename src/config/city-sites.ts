/** Authored campaign districts. See docs/specs/city-sites.md. */
import type { WorldQuery } from '@/sim/world/types';
import type { CourseTarget, RoadRoute } from './target-course';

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
  readonly links?: readonly RoadRoute[];
  readonly blocks?: readonly { dx: number; dz: number }[];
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
// District seeds are independent of mission IDs. Terrace the steepest passes to meet the roads.
export const CIVIC_CENTRES = [
  { id: 16, name: 'Kilbrae', x: -1550, z: 7600 },
  { id: 18, name: 'Strathmore', x: 1550, z: 5100, height: 164 },
  { id: 22, name: 'Dunrock', x: -1550, z: 3050 },
  { id: 25, name: 'Glenhaven', x: 1550, z: 1300 },
  { id: 27, name: 'Alderwick', x: 1550, z: 300 },
  { id: 101, name: 'Westburn', x: -1550, z: 6600 },
  { id: 102, name: 'Eastbank', x: 1550, z: 6100, height: 180 },
  { id: 103, name: 'Lochside', x: -1550, z: 4400, height: 221 },
  { id: 104, name: 'Bracken', x: 1550, z: 3900, height: 110 },
  { id: 105, name: 'Northgate', x: -1550, z: 1600 },
  { id: 106, name: 'Stonecross', x: -1550, z: 150 },
] as const;
export const CITY_FOOTPRINT = [665, 400] as const;
export const CITY_PLAZA = { width: 104, depth: 88 } as const;
export const CITY_BLOCKS = [-3.5, -2.5, -1.5, -0.5, 0.5, 1.5, 2.5, 3.5];
export const CITY_LOT_X = CITY_BLOCKS.flatMap((i) => [108 * i - 22, 108 * i + 22]);
export const CITY_LOT_Z = CITY_BLOCKS.flatMap((i) => [96 * i - 20, 96 * i + 20]);

// Concentrate tall offices around two business districts. Leave a wide fan
// south of the campaign plazas for the existing routes into all three goals.
function newLot(id: number, dx: number, dz: number, row: number, col: number) {
  if (plans.has(id) && dz > 180 && Math.abs(dx) < 200) return;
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
/** Only the Kilbrae radar stands in a plaza. Other objectives use occupied lots. */
export function hasCity(id: number) {
  return id === 18;
}

// Per row, count blocks west and east of the avenue, north to south.
// City seeds stay stable when mission IDs change.
const outskirts: Record<number, readonly [string, string]> = {
  16: ['23566653', '35666542'],
  18: ['35666642', '23566553'],
  22: ['24666532', '25666663'],
  25: ['13566665', '36566532'],
  27: ['25566642', '34666653'],
  101: ['34666532', '24666662'],
  102: ['25666653', '35666531'],
  103: ['36566631', '13566665'],
  104: ['25666553', '36666542'],
  105: ['35666661', '24666542'],
  106: ['36666532', '12566663'],
};

/** Reserve the street grid plus both kerbs, leaving vegetation in corner cutbacks. */
export function withinDistrict(c: (typeof CIVIC_CENTRES)[number], x: number, z: number) {
  const dx = x - c.x,
    dz = z - c.z;
  if (Math.abs(dx) > 665 || Math.abs(dz) > 400) return false;
  const side = outskirts[c.id]![dx < 0 ? 0 : 1];
  for (let i = Math.max(0, Math.floor((dz + 367) / 96)); i <= Math.min(7, Math.floor((dz + 401) / 96)); i++)
    if (Math.abs(dx) <= 108 * Number(side[i]) + 17) return true;
  return false;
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
  const [west, east] = outskirts[t.id]!;
  const blocks: { dx: number; dz: number }[] = [];
  for (let row = 0; row < 8; row++) {
    const left = Number(west[row]),
      right = Number(east[row]);
    for (let col = -left; col < right; col++) {
      const dx = (col + 0.5) * 108,
        dz = (row - 3.5) * 96;
      blocks.push({ dx, dz });
      for (const u of [-22, 22])
        for (const v of [-20, 20]) {
          const i = row * 2 + Number(v > 0),
            j = (col + 4) * 2 + Number(u > 0);
          const tile = plans.get(t.id)?.[i - 4]?.[j - 4];
          const lot = tile === undefined ? newLot(t.id, dx + u, dz + v, i, j) : buildings[tile];
          const model = lot ?? (Math.abs(dx) > 432 ? 'Apartments' : undefined);
          if (model) put(model, dx + u, dz + v, v > 0 ? 0 : Math.PI);
        }
    }
  }
  // Take the union of adjoining block edges, so each lane meets a cross street.
  for (let row = 0; row <= 8; row++) {
    const width = (side: string) => Math.max(Number(side[row - 1] ?? 0), Number(side[row] ?? 0));
    const left = width(west),
      right = width(east);
    roads.push({
      x: t.x + (right - left) * 54,
      z: t.z + (row - 4) * 96,
      width: (left + right) * 108 + 16,
      depth: 16,
    });
  }
  for (let col = -6; col <= 6; col++) {
    const rows = Array.from(col < 0 ? west : east, (n) => Number(n) >= Math.abs(col));
    const first = rows.indexOf(true),
      last = rows.lastIndexOf(true) + 1;
    roads.push({
      x: t.x + col * 108,
      z: t.z + (first + last - 8) * 48,
      width: col ? 16 : 22,
      depth: (last - first) * 96 + 16,
    });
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
  return {
    name: t.name.split(' ')[0] ?? t.name,
    x: t.x,
    z: t.z,
    radius: 770,
    blocks,
    objects,
    roads,
    walkers,
  };
}

type CityWorld = WorldQuery & {
  source?: string;
  targets?: readonly CourseTarget[];
  cities?: readonly CitySite[];
};
export function citySites(world: CityWorld): readonly CitySite[] {
  if (world.source !== 'authored' || world.halfExtent < 20000) return [];
  // The full set survives shallow run copies with filtered or empty target lists.
  if (world.cities) return world.cities;
  return world.targets?.length ? CIVIC_CENTRES.map((centre) => layOut(centre, world)) : [];
}
