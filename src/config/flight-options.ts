import {
  TIMES_OF_DAY as TIMES,
  WEATHER_OPTIONS as WEATHER,
  type TimeOfDay,
  type Weather,
} from './sky-weather';

export const CAMERAS = ['chase', 'profile', 'wide', 'orbit'] as const;
export { TIMES, WEATHER };
export type CameraChoice = (typeof CAMERAS)[number];
export interface FlightOptionsState {
  camera: CameraChoice;
  time: TimeOfDay;
  weather: Weather;
  cockpit: boolean;
  ambient: boolean;
}

function choice<T extends string>(choices: readonly T[], raw: unknown): T {
  return choices.find((item) => item === raw) ?? choices[0]!;
}

export function sanitizeOptions(raw: unknown): FlightOptionsState {
  const state = raw as Partial<FlightOptionsState> | null;
  return {
    camera: choice(CAMERAS, state?.camera),
    time: choice(TIMES, state?.time),
    weather: choice(WEATHER, state?.weather),
    cockpit: state?.cockpit === true,
    ambient: state == null || state.ambient === true,
  };
}
