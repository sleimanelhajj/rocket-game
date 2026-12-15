/** Presentation only. See docs/specs/sky-weather.md. */
import { inverseLerp, lerp } from '@/core/math';
import { ENVIRONMENT_CONFIG } from './environment';

export const TIMES_OF_DAY = ['auto', 'morning', 'day', 'sunset'] as const;
export const WEATHER_OPTIONS = [
  'auto',
  'clear',
  'partly',
  'cloudy',
  'mist',
  'drizzle',
  'rain',
  'after',
] as const;
export type TimeOfDay = (typeof TIMES_OF_DAY)[number];
export type Weather = (typeof WEATHER_OPTIONS)[number];

interface Conditions {
  readonly cloud: number;
  /** Current precipitation at ground level. */
  readonly rain: number;
  /** Surface water left behind by the front. */
  readonly wetness: number;
  /** Additional low-level moisture, independent of the cloud deck. */
  readonly mist: number;
  /** Visual wind strength, normalized to the strongest storm. */
  readonly wind: number;
}

export interface SkyState extends Conditions {
  readonly daylight: number;
  readonly elevationDeg: number;
  readonly azimuthDeg: number;
}

const presets: Record<Exclude<Weather, 'auto'>, Conditions> = {
  clear: { cloud: 0, rain: 0, wetness: 0, mist: 0, wind: 0.2 },
  partly: { cloud: 0.51, rain: 0, wetness: 0, mist: 0.04, wind: 0.44 },
  cloudy: { cloud: 0.86, rain: 0, wetness: 0, mist: 0.12, wind: 0.55 },
  mist: { cloud: 0.33, rain: 0, wetness: 0.19, mist: 1, wind: 0.08 },
  drizzle: { cloud: 0.91, rain: 0.32, wetness: 0.58, mist: 0.42, wind: 0.65 },
  rain: { cloud: 1, rain: 1, wetness: 1, mist: 0.58, wind: 1 },
  after: { cloud: 0.39, rain: 0, wetness: 0.86, mist: 0.27, wind: 0.4 },
};

export function rainAtHeight(rain: number, altitudeM: number): number {
  return rain * (1 - inverseLerp(1200, 1800, altitudeM));
}

const ease = (t: number) => t * t * (3 - 2 * t);
const cover = (seconds: number) => (1 - Math.sin((seconds * 2 * Math.PI) / 180)) / 2;

function front(seconds: number): Conditions {
  const cloud = cover(seconds);
  const rain = cloud * ease(inverseLerp(0.72, 1, cloud));
  // The ground stays saturated after peak rainfall. Sampling the trailing edge
  // keeps the cycle deterministic even when time skips or the game is paused.
  const wetness = Math.max(rain, ease(inverseLerp(0.71, 0.98, cover(seconds - 12))));
  return {
    cloud,
    rain,
    wetness,
    mist: 0.1 * cloud + 0.31 * wetness + 0.17 * rain,
    wind: 0.2 + 0.44 * cloud + 0.36 * rain,
  };
}

/** A loop through the daylight hours, plus an independent three-minute weather front. */
export function skyAt(
  time: TimeOfDay,
  weather: Weather,
  seconds: number,
  sun = ENVIRONMENT_CONFIG.lighting,
): SkyState {
  const phase = (seconds * 2 * Math.PI) / 480;
  const daylight = time === 'auto' ? (1 + Math.cos(phase)) / 2 : { morning: 0.27, day: 1, sunset: 0 }[time];
  const eastWest = time === 'auto' ? Math.sin(phase) : { morning: -1, day: 0, sunset: 1 }[time];
  return {
    ...(weather === 'auto' ? front(seconds) : presets[weather]),
    daylight,
    elevationDeg: lerp(6, sun.sunElevationDeg, daylight),
    azimuthDeg: sun.sunAzimuthDeg + eastWest * 65,
  };
}

/** Blend all consumers against the same snapshot, including interruptions mid-transition. */
export function blendSky(from: SkyState, to: SkyState, elapsed: number): SkyState {
  if (elapsed >= 1.65) return to;
  const t = ease(inverseLerp(0, 1.65, elapsed));
  return {
    cloud: lerp(from.cloud, to.cloud, t),
    rain: lerp(from.rain, to.rain, t),
    wetness: lerp(from.wetness, to.wetness, t),
    mist: lerp(from.mist, to.mist, t),
    wind: lerp(from.wind, to.wind, t),
    daylight: lerp(from.daylight, to.daylight, t),
    elevationDeg: lerp(from.elevationDeg, to.elevationDeg, t),
    azimuthDeg: lerp(from.azimuthDeg, to.azimuthDeg, t),
  };
}
