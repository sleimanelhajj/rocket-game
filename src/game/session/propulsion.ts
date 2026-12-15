export type Propulsion = 'booster' | 'cruise' | 'off';

export interface PropulsionVisual {
  readonly propulsion: Propulsion;
  /** The solid booster is still on the airframe (on the launcher and while it burns). */
  readonly boosterAttached: boolean;
}

export function toPropulsionVisual(onPad: boolean, departing: boolean, engineOn: boolean): PropulsionVisual {
  if (onPad) return { propulsion: 'off', boosterAttached: true };
  if (departing) return { propulsion: 'booster', boosterAttached: true };
  return { propulsion: engineOn ? 'cruise' : 'off', boosterAttached: false };
}
