/** Sim phase → what the visuals should show. Spec: docs/specs/missile-tomahawk.md §2 (staging) */
import type { MissilePhase } from '@/sim/missile/types';

export type Propulsion = 'booster' | 'cruise' | 'off';

export interface PropulsionVisual {
  readonly propulsion: Propulsion;
  /** The solid booster is still on the airframe (on the launcher and while it burns). */
  readonly boosterAttached: boolean;
}

export function toPropulsionVisual(phase: MissilePhase, fuelKg: number): PropulsionVisual {
  switch (phase) {
    case 'onLauncher':
      return { propulsion: 'off', boosterAttached: true };
    case 'boost':
      return { propulsion: 'booster', boosterAttached: true };
    case 'flight':
      return { propulsion: fuelKg > 0 ? 'cruise' : 'off', boosterAttached: false };
    default:
      return { propulsion: 'off', boosterAttached: false };
  }
}
