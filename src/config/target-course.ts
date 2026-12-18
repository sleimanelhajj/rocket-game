/** Arcade objectives on the Distance Run island. See target-course.md. */
import { civilianPlots, plotBuildings, STRUCTURE_BOXES } from './civilian-sites';
import { CIVIC_CENTRES, CITY_BOXES } from './city-sites';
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
  JetA: [16, 6, 22],
  JetB: [16, 6, 22],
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

const COURSE_PAD_Z = 26_000;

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

// The ten original save IDs stay stable even when a new site precedes them.
export const TARGETS: readonly TargetSpec[] = [
  site(SCOUT_ID, 'Advance scout', 'Scout', 0, 120, 90),
  site(1, 'Tank', 'Tank', -2, 350, 180),
  {
    ...commandPost(11, 'Lt. Rusk · West village', 0, 350),
    briefing: 'host36',
    plot: 'Rusk is about to open the floodgates above the village.',
  },
  site(2, 'Radar', 'Radar', 80, 845, 1350),
  site(3, 'Valley army truck', 'Truck', -280, 1120, 6600, 'valley'),
  district(12, 'Westburn command center', 101, 76, 356, 'Offices', 3400),
  district(13, 'Eastbank signal exchange', 102, -292, 260, 'Crown', 4200),
  site(4, 'Base barracks', 'Barracks', 725, 2150, 10500),
  commandPost(14, 'Slate command tower', 3, 6100),
  site(15, 'Hilltop garrison', 'Barracks', 1150, 3325, 7600),
  site(16, 'Kilbrae patrol', 'Tank', -1650, 4100, 9400),
  site(31, 'Kilbrae supply truck', 'Truck', -1690, 4129, 9600),
  facility(36, 'Kilbrae headquarters', -1942, 4032, 'Pinnacle', 9900, 'CityHQ'),
  site(5, 'Missile defence system', 'DefenceSystem', -1900, 5300, 18000),
  district(17, 'Lochside research center', 103, 184, 164, 'Crown', 13500, 'Research'),
  site(18, 'Strathmore relay', 'Radar', -2400, 7350, 15800),
  site(32, 'Strathmore tank', 'Tank', -2440, 7379, 16000),
  {
    ...site(37, 'Director Nyra · Strathmore', 'Safehouse', -2368, 7186, 16500),
    plot: 'Nyra just signed an order to cut power to the hospitals.',
  },
  site(19, 'Ridge guard', 'Tank', 4550, 7500, 18000),
  site(6, 'Ridge army truck', 'Truck', 3950, 9150, 25500, 'ridge'),
  district(20, 'Bracken headquarters', 104, -248, -68, 'Pinnacle', 22500, 'CityHQ'),
  site(21, 'Lake outpost', 'Barracks', 4000, 11600, 25000),
  site(22, 'Dunrock battery', 'DefenceBattery', -4250, 12800, 27500),
  site(33, 'Dunrock guard', 'Tank', -4290, 12829, 28000),
  {
    ...site(38, 'Major Corvin · Dunrock', 'Safehouse', -4110, 12676, 28500),
    plot: 'Corvin wants the last bridge down before the refugees cross.',
  },
  facility(23, 'Dunrock intelligence bureau', -4542, 12732, 'Crown', 30500),
  site(7, 'Airfield hangar', 'Hangar', -5600, 17300, 33750),
  site(8, 'Parked fighter A', 'JetA', -5618, 17295, 56250),
  district(24, 'Northgate command center', 105, -32, 356, 'Offices', 33000),
  site(9, 'Parked fighter B', 'JetB', -5582, 17295, 56250),
  site(25, 'Glenhaven garrison', 'Barracks', 6000, 19100, 41000),
  site(34, 'Glenhaven supply truck', 'Truck', 6040, 19129, 41500),
  {
    ...site(39, 'Prefect Soren · Glenhaven', 'Safehouse', 6076, 18936, 42000),
    plot: 'Soren has ordered the rescue ships turned away.',
  },
  facility(26, 'Glenhaven research center', 5752, 18840, 'Tower', 44500, 'Research'),
  site(27, 'Alderwick gate', 'DefenceSystem', 6850, 22900, 48000),
  site(35, 'Alderwick patrol', 'Tank', 6890, 22929, 48500),
  {
    ...site(40, 'General Veyr · Alderwick', 'Safehouse', 6882, 22736, 49000),
    plot: 'Veyr is ordering the city burned before he retreats.',
  },
  district(28, 'Stonecross headquarters', 106, -184, 28, 'Pinnacle', 51500, 'CityHQ'),
  site(10, 'Missile defence battery', 'DefenceBattery', 8400, 27500, 90000),
  site(30, 'Marshal Voss’s base', 'Headquarters', 0, 30000, 120000),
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
