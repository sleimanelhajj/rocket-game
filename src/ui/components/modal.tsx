/** Modal dialog with focus trap, Esc to close, focus restore. Spec: docs/specs/ui-kit.md §4 */
import type { ComponentChildren, TargetedKeyboardEvent, TargetedMouseEvent } from 'preact';
import { useEffect, useId, useRef } from 'preact/hooks';
import { IconButton } from './button';
import { IconClose } from './icons';
import { getFocusable, trapTab } from './focus';
import { cx } from './cx';
import './modal.css';

export interface ModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly title: string;
  readonly children: ComponentChildren;
  readonly footer?: ComponentChildren;
  readonly closeOnBackdrop?: boolean;
  readonly showCloseButton?: boolean;
  readonly class?: string;
}

export function Modal(props: ModalProps) {
  return props.open ? <ModalDialog {...props} /> : null;
}

function ModalDialog({
  onClose,
  title,
  children,
  footer,
  closeOnBackdrop = true,
  showCloseButton = true,
  class: className,
}: ModalProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = dialogRef.current;
    if (dialog) {
      const preferred = dialog.querySelector<HTMLElement>('[autofocus]');
      (preferred ?? getFocusable(dialog).find((el) => !el.dataset.modalClose) ?? dialog).focus();
    }
    return () => previous?.focus();
  }, []);

  const onKeyDown = (e: TargetedKeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
    } else if (e.key === 'Tab' && dialogRef.current) {
      trapTab(dialogRef.current, e);
    }
  };

  const onBackdrop = (e: TargetedMouseEvent<HTMLDivElement>) => {
    if (closeOnBackdrop && e.target === e.currentTarget) onClose();
  };

  return (
    <div class="ui-modal__backdrop" onClick={onBackdrop}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        class={cx('ui-modal', className)}
        onKeyDown={onKeyDown}
      >
        <header class="ui-modal__header">
          <h2 id={titleId} class="ui-modal__title">
            {title}
          </h2>
          {showCloseButton && (
            <IconButton label="Close" icon={<IconClose />} onClick={onClose} data-modal-close="true" />
          )}
        </header>
        <div class="ui-modal__body">{children}</div>
        {footer && <footer class="ui-modal__footer">{footer}</footer>}
      </div>
    </div>
  );
}
