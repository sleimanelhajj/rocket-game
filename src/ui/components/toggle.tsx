/** Toggle switch. Spec: docs/specs/ui-kit.md §4 */
import { useId } from 'preact/hooks';
import { cx } from './cx';
import './toggle.css';

export interface ToggleProps {
  readonly label: string;
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
  readonly description?: string;
  readonly disabled?: boolean;
  readonly class?: string;
}

export function Toggle({ label, checked, onChange, description, disabled = false, class: className }: ToggleProps) {
  const labelId = useId();
  const descId = useId();
  return (
    <div class={cx('ui-toggle', className)}>
      <div class="ui-toggle__text">
        <span id={labelId} class="ui-label">
          {label}
        </span>
        {description && (
          <span id={descId} class="ui-toggle__desc">
            {description}
          </span>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={labelId}
        aria-describedby={description ? descId : undefined}
        disabled={disabled}
        class={cx('ui-toggle__switch', checked && 'ui-toggle__switch--on')}
        onClick={() => {
          if (!disabled) onChange(!checked);
        }}
      >
        <span class="ui-toggle__thumb" />
      </button>
    </div>
  );
}
