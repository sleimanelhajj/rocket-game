// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { Button, Modal } from './index';

afterEach(cleanup);

describe('Modal', () => {
  it('renders nothing when closed', () => {
    render(
      <Modal open={false} onClose={() => undefined} title="Paused">
        body
      </Modal>,
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('is a labelled modal dialog when open', () => {
    render(
      <Modal open onClose={() => undefined} title="Paused">
        body
      </Modal>,
    );
    const dialog = screen.getByRole('dialog', { name: 'Paused' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
  });

  it('calls onClose on Escape', () => {
    const onClose = vi.fn();
    render(
      <Modal open onClose={onClose} title="Paused">
        body
      </Modal>,
    );
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('calls onClose from the close button', () => {
    const onClose = vi.fn();
    render(
      <Modal open onClose={onClose} title="Paused">
        body
      </Modal>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('moves focus inside and traps Tab', () => {
    render(
      <Modal open onClose={() => undefined} title="Paused" showCloseButton={false}>
        <Button>First</Button>
        <Button>Last</Button>
      </Modal>,
    );
    const first = screen.getByRole('button', { name: 'First' });
    const last = screen.getByRole('button', { name: 'Last' });
    expect(document.activeElement).toBe(first);
    last.focus();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Tab' });
    expect(document.activeElement).toBe(first);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);
  });

  it('restores focus to the previously focused element on close', () => {
    const outside = document.createElement('button');
    document.body.appendChild(outside);
    outside.focus();
    const { rerender } = render(
      <Modal open onClose={() => undefined} title="Paused">
        <Button>Inside</Button>
      </Modal>,
    );
    expect(document.activeElement).not.toBe(outside);
    rerender(
      <Modal open={false} onClose={() => undefined} title="Paused">
        <Button>Inside</Button>
      </Modal>,
    );
    expect(document.activeElement).toBe(outside);
    outside.remove();
  });
});
