/** Button + IconButton. Spec: docs/specs/ui-kit.md §4 */
import type { ButtonHTMLAttributes, ComponentChildren } from 'preact';
import { cx } from './cx';
import './button.css';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

type NativeButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'size' | 'icon' | 'class' | 'className'>;
type ClickHandler = NativeButtonProps['onClick'];

/** Never fire clicks while disabled (some environments still dispatch synthetic clicks). */
function guardDisabled(disabled: unknown, onClick: ClickHandler): ClickHandler {
  return disabled ? undefined : onClick;
}

export interface ButtonProps extends NativeButtonProps {
  readonly children: ComponentChildren;
  readonly variant?: ButtonVariant;
  readonly size?: ButtonSize;
  /** Icon rendered before the label. */
  readonly icon?: ComponentChildren;
  /** Icon rendered after the label. */
  readonly iconEnd?: ComponentChildren;
  readonly fullWidth?: boolean;
  readonly class?: string;
}

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  icon,
  iconEnd,
  fullWidth = false,
  type = 'button',
  class: className,
  onClick,
  ...rest
}: ButtonProps) {
  return (
    <button
      {...rest}
      onClick={guardDisabled(rest.disabled, onClick)}
      type={type}
      class={cx('ui-btn', `ui-btn--${variant}`, `ui-btn--${size}`, fullWidth && 'ui-btn--full', className)}
    >
      {icon && <span class="ui-btn__icon">{icon}</span>}
      <span class="ui-btn__label">{children}</span>
      {iconEnd && <span class="ui-btn__icon">{iconEnd}</span>}
    </button>
  );
}

export interface IconButtonProps extends Omit<NativeButtonProps, 'children'> {
  /** Accessible name (also used as tooltip). */
  readonly label: string;
  readonly icon: ComponentChildren;
  readonly variant?: ButtonVariant;
  readonly size?: ButtonSize;
  readonly class?: string;
}

export function IconButton({
  label,
  icon,
  variant = 'ghost',
  size = 'md',
  type = 'button',
  class: className,
  onClick,
  ...rest
}: IconButtonProps) {
  return (
    <button
      {...rest}
      onClick={guardDisabled(rest.disabled, onClick)}
      type={type}
      aria-label={label}
      title={label}
      class={cx('ui-btn', 'ui-btn--icon', `ui-btn--${variant}`, `ui-btn--${size}`, className)}
    >
      <span class="ui-btn__icon">{icon}</span>
    </button>
  );
}
