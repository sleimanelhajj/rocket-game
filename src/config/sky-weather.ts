/** Presentation only. See docs/specs/sky-weather.md. */
import { inverseLerp, lerp } from '@/core/math';
import { ENVIRONMENT_CONFIG } from './environment';

export const TIMES_OF_DAY = ['auto', 'morning', 'day', 'sunset'] as const;
export const WEATHER_OPTIONS = ['auto', 'clear', 'cloudy', 'rain'] as const;
export type TimeOfDay = (typeof TIMES_OF_DAY)[number];
export type Weather = (typeof WEATHER_OPTIONS)[number];

export interface SkyState {
  readonly daylight: number;
  readonly cloud: number;
  readonly rain: number;
  readonly elevationDeg: number;
  readonly azimuthDeg: number;
}

export function rainAtHeight(rain: number, altitudeM: number): number {
  return rain * (1 - inverseLerp(1200, 1800, altitudeM));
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
  const cloud =
    weather === 'auto'
      ? (1 - Math.sin((seconds * 2 * Math.PI) / 180)) / 2
      : { clear: 0, cloudy: 0.72, rain: 1 }[weather];
  const wet = inverseLerp(0.72, 1, cloud);
  return {
    daylight,
    cloud,
    rain: cloud * wet * wet * (3 - 2 * wet),
    elevationDeg: lerp(6, sun.sunElevationDeg, daylight),
    azimuthDeg: sun.sunAzimuthDeg + eastWest * 65,
  };
}
