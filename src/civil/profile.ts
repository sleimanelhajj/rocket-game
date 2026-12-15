// Fixed NS-13 replay. See docs/specs/new-shepard-profile.md for evidence and assumptions.
const FT_TO_M = 0.3048;
const MPH_TO_MPS = 0.44704;
export const FLIGHT_SECONDS = 609;
export const APOGEE_M = 346_964 * FT_TO_M;
export const SITE_MSL_M = (350_611 - 346_964) * FT_TO_M;
export const MAX_SPEED_MPS = 2232 * MPH_TO_MPS;

// Estimates relative to liftoff from the generic TechRise event table.
export const CUTOFF_S = 139;
export const SEPARATION_S = 155;
const ENTRY_S = 341;
export const DROGUE_S = 494;
export const CHUTE_S = 510;

const EARTH_RADIUS_M = 6_371_000;
const APEX_RADIUS_M = EARTH_RADIUS_M + SITE_MSL_M + APOGEE_M;
const APEX_GRAVITY = 9.80665 * (EARTH_RADIUS_M / APEX_RADIUS_M) ** 2;
const RATE_PER_S = Math.sqrt((2 * APEX_GRAVITY) / APEX_RADIUS_M);
export const APOGEE_S = CUTOFF_S + Math.asinh((MAX_SPEED_MPS * RATE_PER_S) / APEX_GRAVITY) / RATE_PER_S;

export const EVENTS = [
  { seconds: 0, label: 'Liftoff' },
  { seconds: CUTOFF_S, label: 'Cutoff' },
  { seconds: SEPARATION_S, label: 'Separation' },
  { seconds: APOGEE_S, label: 'Apogee' },
  { seconds: DROGUE_S, label: 'Drogues' },
  { seconds: CHUTE_S, label: 'Main chutes' },
  { seconds: FLIGHT_SECONDS, label: 'Touchdown' },
] as const;

type Point = readonly [seconds: number, altitudeM: number, speedMps: number, accelerationMps2: number];

// Exact solution for the first-order expansion of gravity about apogee.
// sinh²(u/2) avoids subtracting nearly equal values at the turning point.
function coast(seconds: number): Point {
  const u = (APOGEE_S - seconds) * RATE_PER_S;
  return [
    seconds,
    APOGEE_M - APEX_RADIUS_M * Math.sinh(u / 2) ** 2,
    (APEX_GRAVITY * Math.sinh(u)) / RATE_PER_S,
    -APEX_GRAVITY * Math.cosh(u),
  ];
}

// Illustrative interpolation points, not telemetry. Preserve altitude and speed
// at cutoff while allowing the coordinate acceleration to change abruptly.
const ASCENT: readonly Point[] = [
  [0, 0, 0, 4],
  [55, 7800, 277, 4],
  [100, 25000, 560, 8],
  [CUTOFF_S, coast(CUTOFF_S)[1], MAX_SPEED_MPS, 16],
];
const DESCENT: readonly Point[] = [
  coast(ENTRY_S),
  [360, 41500, -1080, -4],
  [366, 34980, -1090, 0],
  [380, 20800, -845, 39],
  [395, 12400, -320, 19],
  [413, 8800, -140, 4],
  [450, 5040, -85, 0.5],
  [DROGUE_S, 1564, -75, 0.3],
  [500, 1217, -40, 1],
  [CHUTE_S, 850, -35, 0],
  [520, 639, -7.2, 0],
  [608.5, 1.8, -7.2, 0],
  [FLIGHT_SECONDS, 0, 0, 0],
];

// Quintic Hermite interpolation of height. The derivatives share the same
// coefficients, so scrubbing, pausing and playback all agree.
function interpolate(seconds: number, start: Point, end: Point): Point {
  const [t0, h0, v0, a0] = start;
  const [t1, h1, v1, a1] = end;
  const dt = t1 - t0;
  const x = (seconds - t0) / dt;
  const c1 = v0 * dt;
  const c2 = (a0 * dt ** 2) / 2;
  const dh = h1 - h0 - c1 - c2;
  const dv = (v1 - v0) * dt - 2 * c2;
  const da = (a1 - a0) * dt ** 2;
  const c3 = 10 * dh - 4 * dv + da / 2;
  const c4 = -15 * dh + 7 * dv - da;
  const c5 = 6 * dh - 3 * dv + da / 2;
  return [
    seconds,
    h0 + x * (c1 + x * (c2 + x * (c3 + x * (c4 + x * c5)))),
    (c1 + x * (2 * c2 + x * (3 * c3 + x * (4 * c4 + 5 * c5 * x)))) / dt,
    (2 * c2 + x * (6 * c3 + x * (12 * c4 + 20 * c5 * x))) / dt ** 2,
  ];
}

function pointAt(seconds: number): Point {
  if (seconds >= CUTOFF_S && seconds < ENTRY_S) return coast(seconds);
  const points = seconds < CUTOFF_S ? ASCENT : DESCENT;
  let previous: Point | undefined;
  for (const point of points) {
    if (seconds === point[0]) return point;
    // Expand from the later endpoint to avoid cancellation near zero at touchdown.
    if (previous && seconds < point[0])
      return seconds >= ENTRY_S
        ? interpolate(seconds, point, previous)
        : interpolate(seconds, previous, point);
    previous = point;
  }
  throw new RangeError('Invalid replay time');
}

function phaseAt(seconds: number): string {
  if (seconds < CUTOFF_S) return 'Ascent';
  if (seconds < SEPARATION_S) return 'Coast';
  if (seconds < APOGEE_S) return 'Capsule coast';
  if (seconds < ENTRY_S) return 'Free fall';
  if (seconds < DROGUE_S) return 'Reentry';
  if (seconds < CHUTE_S) return 'Drogue descent';
  if (seconds < FLIGHT_SECONDS) return 'Parachute descent';
  return 'Landed';
}

/** Height above launch ground. Upward is positive for both derivatives. */
export function sampleFlight(seconds: number) {
  const t = Math.max(0, Math.min(seconds, FLIGHT_SECONDS));
  const [, altitudeM, speedMps, accelerationMps2] = pointAt(t);
  return { altitudeM, speedMps, accelerationMps2, phase: phaseAt(t) };
}
