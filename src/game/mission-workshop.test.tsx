// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { Garage } from '@/ui/screens/garage';
import { TARGETS } from '@/config/target-course';
import { createArcSession } from './arc-session';
import { createUiStateStore } from './stores';

afterEach(() => {
  cleanup();
  localStorage.clear();
});
function workshop(vehicle: number, level: number, warhead = level) {
  localStorage.setItem(
    'missile-launcher:career:v1',
    JSON.stringify({
      version: 4,
      vehicle,
      cash: 100000,
      levels: {
        fuel: level,
        propulsion: level,
        controls: level,
        warhead,
        radius: level,
        income: level,
        structure: vehicle ? 2 : 0,
      },
    }),
  );
  const ui = createUiStateStore();
  const s = createArcSession(
    {
      groundHeightAt: () => 0,
      seaLevel: -1,
      halfExtent: 20000,
      targets: TARGETS.map((t) => ({
        ...t,
        x: t.east,
        z: -t.north,
        y: 0,
        range: Math.hypot(t.east, t.north),
      })),
      launchPad: { x: 0, z: 0, heightM: 0 },
    },
    ui,
  );
  ui.openGarage();
  render(<Garage view={s.view} units="metric" actions={ui} results={false} overloaded={false} />);
  return s;
}
it('promotes a fully upgraded rocket and provides a reversible finale shortcut', () => {
  const s = workshop(0, 8);
  expect(screen.getByText(/buy next rocket/i)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /Targets/i }));
  fireEvent.click(screen.getByRole('button', { name: /jump to finale/i }));
  expect(s.view.previewMission?.value).toBe(30);
  expect(screen.queryByRole('slider', { name: /radius/i })).toBeNull();
  expect(screen.getByText(/720 m blast/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /return to career/i }));
  expect(s.view.career.value.vehicle).toBe(0);
  s.dispose();
});
it('puts a locked purchase in view on Sarmat', () => {
  const s = workshop(4, 32);
  expect(screen.getByText('Nuclear warhead')).toBeTruthy();
  expect((screen.getByRole('button', { name: /Buy Nuclear/i }) as HTMLButtonElement).disabled).toBe(true);
  s.dispose();
});
it('allows nuclear on Sarmat with Warhead 40 while other tracks are still at 32', () => {
  const s = workshop(4, 32, 40);
  fireEvent.click(screen.getByRole('button', { name: /Buy Nuclear/i }));
  expect(screen.getByRole('switch', { name: /Nuclear warhead/i }).getAttribute('aria-checked')).toBe('true');
  expect(screen.queryByText(/requires Fuel/i)).toBeNull();
  s.dispose();
});
it('switches the purchase to an active toggle after payment', () => {
  const s = workshop(4, 40);
  fireEvent.click(screen.getByRole('button', { name: /Buy Nuclear/i }));
  expect(screen.getByText(/720 m blast/)).toBeTruthy();
  expect(screen.getByRole('switch', { name: /Nuclear warhead/i }).getAttribute('aria-checked')).toBe('true');
  s.dispose();
});
