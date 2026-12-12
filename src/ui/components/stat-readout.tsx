/** Label + value + unit readout (HUD, results). Spec: docs/specs/ui-kit.md §4 */
import { cx } from './cx';
import type { Tone } from './tone';
import './stat-readout.css';

export interface StatReadoutProps {
  readonly label: string;
  readonly value: string;
  readonly unit?: string;
  readonly tone?: Tone;
  readonly size?: 'sm' | 'md' | 'lg';
  readonly align?: 'start' | 'end';
  readonly class?: string;
}

export function StatReadout({
  label,
  value,
  unit,
  tone = 'normal',
  size = 'md',
  align = 'start',
  class: className,
}: StatReadoutProps) {
  return (
    <div
      role="group"
      aria-label={label}
      class={cx('ui-stat', `ui-stat--${tone}`, `ui-stat--${size}`, `ui-stat--${align}`, className)}
    >
      <span class="ui-label ui-stat__label">{label}</span>
      <span class="ui-stat__line">
        <span class="ui-stat__value ui-numeric">{value}</span>
        {unit && <span class="ui-stat__unit">{unit}</span>}
      </span>
    </div>
  );
}
