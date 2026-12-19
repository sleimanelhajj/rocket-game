// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { createArcSession } from '@/game/arc-session';
import { createUiStateStore } from '@/game/stores';
import { NUCLEAR_PRICE, VEHICLES } from '@/config/career';
import { Garage } from './garage';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

function workshop(vehicle: number, level: number, cash: number) {
  const levels = {
    fuel: level,
    controls: level,
    propulsion: level,
    radius: level,
    income: level,
    warhead: level,
    structure: vehicle === 4 ? 2 : 0,
  };
  localStorage.setItem('missile-launcher:career:v1', JSON.stringify({ version: 4, vehicle, cash, levels }));
  const ui = createUiStateStore();
  const session = createArcSession(
    {
      groundHeightAt: () => 0,
      seaLevel: -1,
      halfExtent: 20000,
      launchPad: { x: 0, z: 0, heightM: 0 },
    },
    ui,
  );
  onTestFinished(session.dispose);
  ui.openGarage();
  render(<Garage view={session.view} units="metric" actions={ui} results={false} overloaded={false} />);
  return session.view;
}

const rocket = VEHICLES[1].price;
it.each([
  [0, 7, rocket, 'locked'],
  [0, 8, rocket - 1, 'saving'],
  [0, 8, rocket, 'ready'],
  [4, 39, NUCLEAR_PRICE, 'locked'],
  [4, 40, NUCLEAR_PRICE - 1, 'saving'],
  [4, 40, NUCLEAR_PRICE, 'ready'],
] as const)('shows vehicle %i level %i with %i cash as %s', (vehicle, level, cash, state) => {
  workshop(vehicle, level, cash);
  const button = screen.getByRole('button', { name: vehicle ? /Buy Nuclear/ : /Buy vehicle/ });
  const progress = screen.getByRole('region', { name: 'Campaign progress' });
  const card = button.closest('.garage__purchase');
  expect(progress.contains(card)).toBe(true);
  expect(card?.getAttribute('data-state')).toBe(state);
  expect(card?.querySelector('svg')).toBeTruthy();
  expect(button.hasAttribute('disabled')).toBe(state !== 'ready');
  if (state === 'saving') expect(card?.textContent).toContain('$1 to go');
});

it('keeps the paid payload switch visible on Targets and distinguishes owned from equipped', () => {
  const view = workshop(4, 40, NUCLEAR_PRICE);
  expect(screen.queryByText('All upgrades owned')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /Buy Nuclear/ }));
  expect(screen.getByText('All upgrades owned')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /Targets/ }));
  const toggle = screen.getByRole('switch', { name: /Nuclear warhead/ });
  const card = toggle.closest('.garage__purchase');
  expect(card?.getAttribute('data-state')).toBe('equipped');
  fireEvent.click(toggle);
  expect(card?.getAttribute('data-state')).toBe('owned');
  expect(view.career.value.cash).toBe(0);
});

it('leaves the practice switch usable without spending money', () => {
  const view = workshop(4, 40, NUCLEAR_PRICE);
  fireEvent.click(screen.getByRole('switch', { name: 'Test upgrades & rockets' }));
  expect(screen.queryByRole('button', { name: /Buy Nuclear/ })).toBeNull();
  fireEvent.click(screen.getByRole('switch', { name: /Nuclear warhead/ }));
  fireEvent.click(screen.getByRole('switch', { name: 'Test upgrades & rockets' }));
  expect(view.career.value.cash).toBe(NUCLEAR_PRICE);
  expect(screen.getByRole('button', { name: /Buy Nuclear/ })).toBeTruthy();
});

it('rebuilds the purchase row from the career after reset and undo', () => {
  workshop(4, 40, NUCLEAR_PRICE);
  fireEvent.click(screen.getByRole('button', { name: /Buy Nuclear/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
  fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
  expect(screen.queryByText('All upgrades owned')).toBeNull();
  expect(screen.queryByRole('switch', { name: /Nuclear warhead/ })).toBeNull();
  expect(screen.getByRole('button', { name: /Buy vehicle Tomahawk/ }).hasAttribute('disabled')).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Undo reset' }));
  expect(screen.getByText('All upgrades owned')).toBeTruthy();
  expect(screen.getByRole('switch', { name: /Nuclear warhead/ })).toBeTruthy();
});
