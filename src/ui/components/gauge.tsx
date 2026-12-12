/** Bar gauge (fuel, throttle). Spec: docs/specs/ui-kit.md §4 */
import { cx } from './cx';
import type { Tone } from './tone';
import './gauge.css';

const PERCENT = 100;

export interface GaugeProps {
  readonly label: string;
  /** 0..1, clamped */
  readonly value: number;
  readonly tone?: Tone;
  readonly orientation?: 'horizontal' | 'vertical';
  readonly showValue?: boolean;
  /** Overrides the default "NN%" text. */
  readonly valueText?: string;
  readonly class?: string;
}

export function clamp01(v: number): number {
  return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0;
}

export function Gauge({
  label,
  value,
  tone = 'normal',
  orientation = 'horizontal',
  showValue = true,
  valueText,
  class: className,
}: GaugeProps) {
  const fraction = clamp01(value);
  const percent = Math.round(fraction * PERCENT);
  const text = valueText ?? `${percent}%`;
  return (
    <div class={cx('ui-gauge', `ui-gauge--${orientation}`, `ui-gauge--${tone}`, className)}>
      <div class="ui-gauge__head">
        <span class="ui-label">{label}</span>
        {showValue && <span class="ui-gauge__value ui-numeric">{text}</span>}
      </div>
      <div
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={PERCENT}
        aria-valuenow={percent}
        aria-valuetext={text}
        class="ui-gauge__track"
      >
        <div class="ui-gauge__fill" style={{ '--gauge-fill': String(fraction) }} />
      </div>
    </div>
  );
}
