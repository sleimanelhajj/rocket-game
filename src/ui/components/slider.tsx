/** Slider (range input) with label and value readout. Spec: docs/specs/ui-kit.md §4 */
import type { TargetedEvent } from 'preact';
import { useId } from 'preact/hooks';
import { cx } from './cx';
import './slider.css';

const DEFAULT_STEP = 1;

export interface SliderProps {
  readonly label: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly onChange: (value: number) => void;
  readonly step?: number;
  readonly formatValue?: (value: number) => string;
  readonly disabled?: boolean;
  readonly id?: string;
  readonly class?: string;
}

export function Slider({
  label,
  value,
  min,
  max,
  onChange,
  step = DEFAULT_STEP,
  formatValue = String,
  disabled = false,
  id,
  class: className,
}: SliderProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const onInput = (e: TargetedEvent<HTMLInputElement>) => {
    const next = Number(e.currentTarget.value);
    if (Number.isFinite(next)) onChange(next);
  };
  const text = formatValue(value);
  return (
    <div class={cx('ui-slider', disabled && 'ui-slider--disabled', className)}>
      <div class="ui-slider__head">
        <label for={inputId} class="ui-label">
          {label}
        </label>
        <output for={inputId} class="ui-slider__value ui-numeric">
          {text}
        </output>
      </div>
      <input
        id={inputId}
        type="range"
        class="ui-slider__input"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-valuetext={text}
        onInput={onInput}
      />
    </div>
  );
}
