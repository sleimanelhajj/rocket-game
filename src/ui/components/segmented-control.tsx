/** Segmented control (single choice, radiogroup). Spec: docs/specs/ui-kit.md §4 */
import type { TargetedKeyboardEvent } from 'preact';
import { useId, useRef } from 'preact/hooks';
import { cx } from './cx';
import './segmented-control.css';

export interface SegmentOption<T extends string> {
  readonly value: T;
  readonly label: string;
}

export interface SegmentedControlProps<T extends string> {
  readonly label: string;
  readonly options: ReadonlyArray<SegmentOption<T>>;
  readonly value: T;
  readonly onChange: (value: T) => void;
  readonly disabled?: boolean;
  readonly class?: string;
}

const NEXT_KEYS = new Set(['ArrowRight', 'ArrowDown']);
const PREV_KEYS = new Set(['ArrowLeft', 'ArrowUp']);

export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
  disabled = false,
  class: className,
}: SegmentedControlProps<T>) {
  const labelId = useId();
  const groupRef = useRef<HTMLDivElement>(null);
  const selectedIndex = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );

  const onKeyDown = (e: TargetedKeyboardEvent<HTMLButtonElement>) => {
    const delta = NEXT_KEYS.has(e.key) ? 1 : PREV_KEYS.has(e.key) ? -1 : 0;
    if (delta === 0 || options.length === 0) return;
    e.preventDefault();
    const nextIndex = (selectedIndex + delta + options.length) % options.length;
    const next = options[nextIndex];
    if (!next) return;
    onChange(next.value);
    groupRef.current?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[nextIndex]?.focus();
  };

  return (
    <div class={cx('ui-segmented', className)}>
      <span id={labelId} class="ui-label">
        {label}
      </span>
      <div ref={groupRef} role="radiogroup" aria-labelledby={labelId} class="ui-segmented__group">
        {options.map((o, i) => {
          const selected = i === selectedIndex;
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={selected}
              tabIndex={selected ? 0 : -1}
              disabled={disabled}
              class={cx('ui-segmented__option', selected && 'ui-segmented__option--selected')}
              onClick={() => {
                if (!disabled) onChange(o.value);
              }}
              onKeyDown={onKeyDown}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
