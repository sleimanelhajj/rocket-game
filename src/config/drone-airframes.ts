/** Metric model envelopes and arcade flight tuning. See docs/specs/drone-catalog.md. */

export interface DroneAirframe {
  readonly name: string;
  readonly span: number;
  readonly length: number;
  readonly departure: 'pad' | 'rail' | 'runway';
  /** Origin above the contact surface, excluding any scenery offset. */
  readonly groundHeight: number;
  /** Time on wheels, or vertical rise time for the quad. */
  readonly rollSeconds: number;
  readonly rotationSeconds: number;
  readonly speedScale: number;
  readonly endurance: number;
  readonly handling: number;
  readonly bank: number;
  readonly turnDrag: number;
}

const quadSize = 0.225 / Math.SQRT2 + 0.127;

export const DRONE_AIRFRAMES = [
  {
    name: 'FPV quad',
    span: quadSize,
    length: quadSize,
    departure: 'pad',
    groundHeight: 0.055,
    rollSeconds: 0.42,
    rotationSeconds: 0.45,
    speedScale: 0.62,
    endurance: 1,
    handling: 1.19,
    bank: 0.53,
    turnDrag: 0.21,
  },
  {
    name: 'Shahed-136',
    span: 2.5,
    length: 3.5,
    departure: 'rail',
    groundHeight: 0.28,
    rollSeconds: 0,
    rotationSeconds: 0,
    speedScale: 0.67,
    endurance: 1,
    handling: 1.06,
    bank: 0.63,
    turnDrag: 0.16,
  },
  {
    name: 'MQ-9 Reaper',
    span: 20.1,
    length: 11,
    departure: 'runway',
    groundHeight: 2.1,
    rollSeconds: 1.8,
    rotationSeconds: 0.75,
    speedScale: 0.64,
    endurance: 1,
    handling: 0.92,
    bank: 0.57,
    turnDrag: 0.14,
  },
  {
    name: 'Kızılelma',
    span: 10,
    length: 14.5,
    departure: 'runway',
    groundHeight: 1.85,
    rollSeconds: 1.35,
    rotationSeconds: 0.65,
    speedScale: 0.76,
    endurance: 1.4,
    handling: 1.1,
    bank: 0.89,
    turnDrag: 0.1,
  },
  {
    name: 'X-47B',
    span: 18.93,
    length: 11.63,
    departure: 'runway',
    groundHeight: 2,
    rollSeconds: 1.55,
    rotationSeconds: 0.72,
    speedScale: 0.73,
    endurance: 2,
    handling: 0.96,
    bank: 0.76,
    turnDrag: 0.12,
  },
  {
    name: 'S-70 Okhotnik',
    span: 20,
    length: 14,
    departure: 'runway',
    groundHeight: 2.3,
    rollSeconds: 1.7,
    rotationSeconds: 0.8,
    speedScale: 0.79,
    endurance: 2,
    handling: 0.87,
    bank: 0.65,
    turnDrag: 0.14,
  },
] as const satisfies readonly DroneAirframe[];

export function droneAirframe(index: number): DroneAirframe {
  return DRONE_AIRFRAMES[index] ?? DRONE_AIRFRAMES[0];
}
