/** Arcade objectives on the Distance Run island. See target-course.md. */
import { civilianPlots, plotBuildings, STRUCTURE_BOXES } from './civilian-sites';
import { CIVIC_CENTRES, CITY_BOXES } from './city-sites';
import { COURSE_RANGE } from './finale';
import { VEHICLES, type Career } from './career';

export interface RoadRow {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly pitch: number;
  readonly halfWidth: number;
  readonly distance: number;
  readonly leftY: number;
  readonly rightY: number;
}

export interface RoadRoute {
  readonly rows: readonly RoadRow[];
  readonly length: number;
  readonly bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  readonly terrain?: { cellSizeM: number; groundHeightAt(x: number, z: number): number };
  readonly nearby: ReadonlyMap<number, readonly number[]>;
}

export interface TargetSpec {
  readonly id: number;
  readonly name: string;
  readonly model: string;
  readonly east: number;
  readonly north: number;
  readonly reward: number;
  /** Game collision area, local metres. */
  readonly size: readonly [number, number, number];
  readonly plot?: string;
  readonly briefing?: 'host36' | 'CityHQ' | 'Research';
  readonly road?: 'valley' | 'ridge';
}

export interface CourseTarget extends TargetSpec {
  readonly city?: boolean;
  readonly route?: RoadRoute;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly range: number;
}

const SIZES = {
  Scout: [5, 3, 6],
  Command: CITY_BOXES.Offices!,
  Safehouse: CITY_BOXES.Apartments!,
  Tank: [6.5, 3.8, 14],
  Radar: [18, 19, 16],
  Truck: [5, 4.5, 12],
  Barracks: [36, 12, 22],
  DefenceSystem: [16, 10, 16],
  Hangar: [78, 26, 48],
  DefenceBattery: [30, 9, 26],
  Headquarters: [78, 26, 48],
} as const;

function site(
  id: number,
  name: string,
  model: keyof typeof SIZES,
  east: number,
  north: number,
  reward: number,
  road?: TargetSpec['road'],
): TargetSpec {
  return { id, name, model, east, north, reward, road, size: SIZES[model] };
}

export const COURSE_PAD_Z = 17_550;

type LotModel = 'Offices' | 'Crown' | 'Tower' | 'Pinnacle';

function facility(
  id: number,
  name: string,
  east: number,
  north: number,
  lot: LotModel,
  reward: number,
  briefing?: TargetSpec['briefing'],
): TargetSpec {
  return { ...site(id, name, 'Command', east, north, reward), size: CITY_BOXES[lot]!, briefing };
}

function district(
  id: number,
  name: string,
  districtId: number,
  dx: number,
  dz: number,
  lot: LotModel,
  reward: number,
  briefing?: TargetSpec['briefing'],
) {
  const centre = CIVIC_CENTRES.find((c) => c.id === districtId)!;
  return facility(id, name, centre.x + dx, COURSE_PAD_Z - centre.z - dz, lot, reward, briefing);
}

/** Bind the mission to the actual tower in each village. */
function commandPost(id: number, name: string, plot: number, reward: number): TargetSpec {
  const tower = plotBuildings(civilianPlots[plot]!).find((p) => p.model === 'ClockTower')!;
  return {
    ...site(id, name, 'Command', tower.x, COURSE_PAD_Z - tower.z, reward),
    size: STRUCTURE_BOXES.ClockTower!,
  };
}

export const SCOUT_ID = 41;
export const SCOUT_RUN = { speed: 3.5, distance: 65 } as const;

/** A pre-scout career that already passed the tank keeps its next objective.
 * Practice remains independent and allows the tank and scout in either order. */
export function clearedCourseIds(ids: readonly number[]) {
  return ids.includes(1) && !ids.includes(SCOUT_ID) ? [SCOUT_ID, ...ids] : ids;
}

// Course order is independent of the permanent save IDs.
export const TARGETS: readonly TargetSpec[] = [
  site(SCOUT_ID, 'Advance scout', 'Scout', 0, 120, 10),
  site(1, 'Tank', 'Tank', -2, 250, 15),
  site(2, 'Radar', 'Radar', 80, 570, 20),
  site(3, 'Valley army truck', 'Truck', -280, 1120, 25, 'valley'),
  site(6, 'Ridge army truck', 'Truck', 1410, 1400, 30, 'ridge'),
  site(16, 'Kilbrae patrol', 'Tank', -1300, 1250, 35),
  site(18, 'Strathmore relay', 'Radar', -1450, 2450, 40),
  {
    ...commandPost(11, 'Lt. Rusk · West village', 0, 45),
    briefing: 'host36',
    plot: 'Rusk is leading the first assault on our launch site.',
  },
  district(12, 'Westburn command center', 101, 76, 356, 'Offices', 50),
  district(13, 'Eastbank signal exchange', 102, -292, 260, 'Crown', 55),
  site(4, 'Base barracks', 'Barracks', 725, 2150, 60),
  commandPost(14, 'Slate command tower', 3, 65),
  facility(36, 'Kilbrae headquarters', -1592, 1182, 'Pinnacle', 70, 'CityHQ'),
  site(5, 'Missile defence system', 'DefenceSystem', -2050, 4350, 75),
  district(17, 'Lochside research center', 103, 184, 164, 'Crown', 80, 'Research'),
  {
    ...site(37, 'Director Nyra · Strathmore', 'Safehouse', -1418, 2286, 85),
    plot: 'Nyra has sent the army our launch site coordinates.',
  },
  district(20, 'Bracken headquarters', 104, -248, -68, 'Pinnacle', 90, 'CityHQ'),
  site(22, 'Dunrock battery', 'DefenceBattery', -2950, 8650, 95),
  {
    ...site(38, 'Major Corvin · Dunrock', 'Safehouse', -2810, 8526, 100),
    plot: 'Corvin’s column is moving toward our launch site.',
  },
  facility(23, 'Dunrock intelligence bureau', -3242, 8582, 'Crown', 105),
  site(7, 'Airfield hangar', 'Hangar', -3800, 11650, 110),
  district(24, 'Northgate command center', 105, -32, 356, 'Offices', 115),
  site(25, 'Glenhaven garrison', 'Barracks', 4000, 12900, 120),
  {
    ...site(39, 'Prefect Soren · Glenhaven', 'Safehouse', 4076, 12736, 130),
    plot: 'Soren has sent reinforcements to attack our launch site.',
  },
  facility(26, 'Glenhaven research center', 3752, 12640, 'Tower', 140, 'Research'),
  site(27, 'Alderwick gate', 'DefenceSystem', 4600, 15450, 150),
  {
    ...site(40, 'General Veyr · Alderwick', 'Safehouse', 4632, 15286, 165),
    plot: 'Veyr has ordered a final assault on our launch site.',
  },
  district(28, 'Stonecross headquarters', 106, -184, 28, 'Pinnacle', 180, 'CityHQ'),
  site(10, 'Missile defence battery', 'DefenceBattery', 5600, 18500, 200),
  site(30, 'Marshal Voss’s base', 'Headquarters', 0, COURSE_RANGE, 250),
];

export function targetUnlocked(profile: Career, target: Pick<TargetSpec, 'id'>) {
  return target.id !== 30 || profile.vehicle === VEHICLES.length - 1;
}

export interface TargetMarker {
  readonly x: number;
  readonly y: number;
  readonly direction: number | null;
  readonly distance: number;
}
