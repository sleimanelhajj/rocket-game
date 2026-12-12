/** Pure HUD formatting helpers (node-testable). Spec: docs/specs/hud.md §2 */
import type { UnitSystem } from '@/config/settings-defaults';
import type { Tone } from '@/ui/components';
import {
  CRITICAL_FUEL_FRACTION,
  HIGH_G_WARNING,
  LOW_FUEL_FRACTION,
  MPS_TO_KMH,
  MPS_TO_MPH,
  M_TO_FT,
  PHASE_LABELS,
} from './hud-config';

export interface Formatted {
  readonly value: string;
  readonly unit: string;
}

export const NO_VALUE = '—';
const integer = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
export const cash = (amount: number): string => '$' + integer.format(amount);
export function formatDistance(distanceM: number, units: UnitSystem): string {
  if (!Number.isFinite(distanceM)) return NO_VALUE;
  return units === 'imperial'
    ? integer.format(distanceM * M_TO_FT) + ' ft'
    : integer.format(distanceM) + ' m';
}
const PERCENT = 100;
const G_DECIMALS = 1;

function formatInt(v: number): string {
  if (!Number.isFinite(v)) return NO_VALUE;
  const r = Math.round(v);
  return String(r === 0 ? 0 : r); // avoid "-0"
}

export function formatSpeed(speedMps: number, units: UnitSystem): Formatted {
  return units === 'imperial'
    ? { value: formatInt(speedMps * MPS_TO_MPH), unit: 'mph' }
    : { value: formatInt(speedMps * MPS_TO_KMH), unit: 'km/h' };
}

export function formatAltitude(altitudeM: number, units: UnitSystem): Formatted {
  return units === 'imperial'
    ? { value: formatInt(altitudeM * M_TO_FT), unit: 'ft' }
    : { value: formatInt(altitudeM), unit: 'm' };
}

export function formatGLoad(g: number): Formatted {
  return { value: Number.isFinite(g) ? g.toFixed(G_DECIMALS) : NO_VALUE, unit: 'G' };
}

export function formatPercent(fraction: number): Formatted {
  const clamped = Number.isFinite(fraction) ? Math.min(1, Math.max(0, fraction)) : Number.NaN;
  return { value: formatInt(clamped * PERCENT), unit: '%' };
}

export function fuelTone(fraction: number): Tone {
  if (fraction <= CRITICAL_FUEL_FRACTION) return 'danger';
  if (fraction <= LOW_FUEL_FRACTION) return 'warning';
  return 'normal';
}

export function gLoadTone(g: number): Tone {
  return Math.abs(g) >= HIGH_G_WARNING ? 'warning' : 'normal';
}

export function lossLabel(controlsLevel: number): string {
  return controlsLevel === 0 ? 'Tip lost' : controlsLevel === 3 ? 'Wing lost' : 'Fin lost';
}

export function phaseLabel(phase: string, controlsLevel?: number): string {
  if (phase === 'damaged' && controlsLevel !== undefined) return lossLabel(controlsLevel).toUpperCase();
  return PHASE_LABELS[phase] ?? phase.toUpperCase();
}
