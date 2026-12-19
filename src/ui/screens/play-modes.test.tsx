// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { signal } from '@preact/signals';
import { loadLayout, saveLayout, type SandboxPiece } from '@/config/sandbox-layout';
import type { CareerView, UiActions } from '@/ui/app-shell/types';
import { PlayModePanel } from './play-modes';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

it('builds, replaces, erases and restores saved lots', () => {
  const layout = signal<readonly SandboxPiece[]>([]);
  const view = {
    layout,
    career: signal({ vehicle: 0 }),
    unlimitedFuel: signal(false),
    setLayout(pieces: readonly SandboxPiece[]) {
      layout.value = pieces;
      saveLayout(pieces);
      return true;
    },
  } as unknown as CareerView;
  render(
    <PlayModePanel view={view} units="metric" actions={{} as UiActions} results={false} impact={null} />,
  );
  const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
  click('Build city');
  click('Tank');
  click(/^A1 /);
  expect(loadLayout()).toEqual([{ id: 1000, model: 'Tank', x: -176, z: 9456 }]);
  click('Tower');
  click(/^A1 /);
  click(/^G9 /);
  expect(loadLayout()).toEqual([
    { id: 1000, model: 'Tower', x: -176, z: 9456 },
    { id: 1062, model: 'Tower', x: 176, z: 9720 },
  ]);
  click('Erase');
  click(/^A1 /);
  expect(loadLayout()).toHaveLength(1);
  click('Clear lots');
  expect(loadLayout()).toEqual([]);
  click('Undo');
  expect(loadLayout()).toHaveLength(1);
});

it('rejects invalid and duplicate lots', () => {
  const tank = { id: 1000, model: 'Tank', x: -176, z: 9456 };
  saveLayout([tank, tank, { ...tank, id: 1063 }, { ...tank, id: 1001, model: 'unknown' }]);
  expect(loadLayout()).toEqual([tank]);
});

it('handles corrupt and blocked storage without stopping the editor', () => {
  saveLayout([]);
  localStorage.setItem(localStorage.key(0)!, '{');
  expect(loadLayout()).toEqual([]);
  vi.stubGlobal('localStorage', undefined);
  try {
    expect(() => saveLayout([])).not.toThrow();
    expect(loadLayout()).toEqual([]);
  } finally {
    vi.unstubAllGlobals();
  }
});
