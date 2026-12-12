/** Panel: titled surface container. Spec: docs/specs/ui-kit.md §4 */
import type { ComponentChildren } from 'preact';
import { useId } from 'preact/hooks';
import { cx } from './cx';
import './panel.css';

export interface PanelProps {
  readonly children: ComponentChildren;
  readonly title?: string;
  /** Rendered at the right of the header (e.g. a close IconButton). */
  readonly actions?: ComponentChildren;
  readonly variant?: 'solid' | 'translucent';
  readonly class?: string;
}

export function Panel({ children, title, actions, variant = 'solid', class: className }: PanelProps) {
  const titleId = useId();
  return (
    <section
      class={cx('ui-panel', `ui-panel--${variant}`, className)}
      aria-labelledby={title ? titleId : undefined}
    >
      {(title || actions) && (
        <header class="ui-panel__header">
          {title && (
            <h2 id={titleId} class="ui-panel__title">
              {title}
            </h2>
          )}
          {actions && <div class="ui-panel__actions">{actions}</div>}
        </header>
      )}
      <div class="ui-panel__body">{children}</div>
    </section>
  );
}
