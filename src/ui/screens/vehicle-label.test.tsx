// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

it.each([
  ['off', 'Tomahawk', 'BGM-109'],
  ['basic', 'BGM-109', 'Tomahawk'],
  ['full', 'BGM-109', 'Tomahawk'],
])('uses the %s display label before and after buying vehicle 1', async (mode, label, other) => {
  vi.stubEnv('VITE_CRAZYGAMES', mode);
  const { createArcSession } = await import('@/game/arc-session');
  const { createUiStateStore } = await import('@/game/stores');
  const { STORAGE_KEY, VERSION, MAP_REVISION } = await import('@/game/campaign-save');
  const { Garage } = await import('./garage');
  const { PlayModePanel } = await import('./play-modes');
  const levels = { fuel: 8, controls: 8, propulsion: 8, income: 8, structure: 0, radius: 8, warhead: 8 };
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({ version: VERSION, mapRevision: MAP_REVISION, vehicle: 0, cash: 100, best: 0, levels }),
  );
  const { connectPortal, loadPortalCareer } = await import('@/game/portal');
  if (mode === 'full') {
    const SDK = { init() {}, environment: 'local', game: {}, data: sessionStorage };
    vi.stubGlobal('CrazyGames', { SDK });
    const portal = await connectPortal();
    onTestFinished(() => {
      portal.dispose();
      sessionStorage.clear();
    });
  }
  const ui = createUiStateStore();
  const world = {
    groundHeightAt: () => 0,
    seaLevel: -1,
    halfExtent: 20000,
    launchPad: { x: 0, z: 0, heightM: 0 },
  };
  const session = createArcSession(world, ui);
  onTestFinished(session.dispose);
  ui.openGarage();
  const props = { view: session.view, actions: ui, units: 'metric' as const, results: false };
  const garage = render(<Garage {...props} overloaded={false} />);
  expect(screen.getByRole('meter', { name: 'Upgrades for ' + label })).toBeTruthy();
  expect(garage.container.textContent).not.toContain(other);
  fireEvent.click(screen.getByRole('button', { name: 'Buy vehicle ' + label + ' $100' }));
  expect(screen.getByText(label + ' purchased.')).toBeTruthy();
  expect(garage.container.textContent).not.toContain(other);
  expect(JSON.parse(loadPortalCareer()!)).toMatchObject({ vehicle: 1, cash: 0, levels });
  garage.unmount();
  render(<PlayModePanel {...props} />);
  expect(screen.getByRole('option', { name: label }).getAttribute('value')).toBe('1');
  expect(screen.queryByRole('option', { name: other })).toBeNull();
});
