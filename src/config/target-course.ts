/** Static arcade props on the Distance Run island. See target-course.md. */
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
  readonly durationS: number;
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
  readonly road?: 'valley' | 'ridge';
}

export interface CourseTarget extends TargetSpec {
  readonly route?: RoadRoute;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly range: number;
}

export const TARGETS: readonly TargetSpec[] = [
  { id: 1, name: 'Tank', model: 'Tank', east: -2, north: 350, reward: 180, size: [6.5, 3.8, 14] },
  { id: 2, name: 'Radar', model: 'Radar', east: 140, north: 1050, reward: 1350, size: [18, 19, 16] },
  {
    id: 3,
    name: 'Valley army truck',
    model: 'Truck',
    east: -640,
    north: 1970,
    reward: 6600,
    size: [5, 4.5, 12],
    road: 'valley',
  },
  {
    id: 4,
    name: 'Base barracks',
    model: 'Barracks',
    east: 1450,
    north: 4300,
    reward: 10500,
    size: [36, 12, 22],
  },
  {
    id: 5,
    name: 'Missile defence system',
    model: 'DefenceSystem',
    east: -3800,
    north: 10600,
    reward: 36000,
    size: [16, 10, 16],
  },
  {
    id: 6,
    name: 'Ridge army truck',
    model: 'Truck',
    east: 7900,
    north: 18300,
    reward: 51000,
    size: [5, 4.5, 12],
    road: 'ridge',
  },
  {
    id: 7,
    name: 'Airfield hangar',
    model: 'Hangar',
    east: -11200,
    north: 34600,
    reward: 67500,
    size: [78, 26, 48],
  },
  {
    id: 8,
    name: 'Parked fighter A',
    model: 'JetA',
    east: -11218,
    north: 34595,
    reward: 112500,
    size: [16, 6, 22],
  },
  {
    id: 9,
    name: 'Parked fighter B',
    model: 'JetB',
    east: -11182,
    north: 34595,
    reward: 112500,
    size: [16, 6, 22],
  },
  {
    id: 10,
    name: 'Missile defence battery',
    model: 'DefenceBattery',
    east: 16800,
    north: 58000,
    reward: 180000,
    size: [30, 9, 26],
  },
];

export interface TargetMarker {
  readonly x: number;
  readonly y: number;
  readonly direction: number | null;
  readonly distance: number;
}
