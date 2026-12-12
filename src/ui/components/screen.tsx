/** Full-viewport screen wrapper with safe-area padding. Spec: docs/specs/ui-kit.md §4 */
import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { cx } from './cx';
import './screen.css';

export interface ScreenProps {
  readonly children: ComponentChildren;
  /** Accessible name of the region. */
  readonly title: string;
  readonly backdrop?: 'opaque' | 'dim' | 'none';
  readonly align?: 'center' | 'start';
  readonly class?: string;
}

export function Screen({ children, title, backdrop = 'opaque', align = 'center', class: className }: ScreenProps) {
  const ref = useRef<HTMLDivElement>(null);
  // `autofocus` is only honoured by browsers on page load; focus it when the screen mounts.
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('[autofocus]')?.focus();
  }, []);
  return (
    <div
      ref={ref}
      role="region"
      aria-label={title}
      class={cx('ui-screen', `ui-screen--${backdrop}`, `ui-screen--${align}`, className)}
    >
      <div class="ui-screen__content">{children}</div>
    </div>
  );
}
