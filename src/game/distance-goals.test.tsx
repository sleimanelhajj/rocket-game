// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { createArcSession } from './arc-session';
import { createHudStore, createUiStateStore } from './stores';
import { NEUTRAL_CONTROLS } from '@/core';
import { Garage } from '@/ui/screens/garage';
import { TARGETS } from '@/config/target-course';
const site = { ...TARGETS[0]!, x: 0, y: 0, z: -55, range: 55 };
const world = {
  groundHeightAt: () => 0,
  seaLevel: -1,
  halfExtent: 100000,
  launchPad: { x: 0, z: 0, heightM: 0 },
  targets: [site],
};
beforeEach(() => localStorage.clear());
afterEach(cleanup);
afterEach(() => vi.restoreAllMocks());
it('persists the career result before the separate ghost and keeps day counts fresh on other tabs', () => {
  const writes = vi.spyOn(Storage.prototype, 'setItem');
  const ui = createUiStateStore();
  const s = createArcSession(world, ui);
  ui.openGarage();
  const refresh = vi.spyOn(s.view, 'refreshDaily');
  render(<Garage view={s.view} units="metric" actions={ui} results={false} overloaded={false} />);
  window.dispatchEvent(new Event('focus'));
  expect(refresh).toHaveBeenCalled();
  ui.play();
  s.view.launch();
  for (let i = 0; i < 800 && s.run.phase !== 'crashed'; i++) s.step(NEUTRAL_CONTROLS, 1 / 60);
  const keys = writes.mock.calls.map(([key]) => key);
  expect(keys).toContain('missile-launcher:ghost:v1');
  expect(keys.indexOf('missile-launcher:career:v1')).toBeLessThan(keys.indexOf('missile-launcher:ghost:v1'));
  s.dispose();
});
it.each([true, false])(
  'integrates contact, history, practice isolation and once-only pay (practice=%s)',
  (practice) => {
    const ui = createUiStateStore();
    const s = createArcSession(world, ui);
    ui.openGarage();
    s.view.setUnlimitedFuel(practice);
    ui.play();
    s.view.launch();
    for (let i = 0; i < 800 && s.run.phase !== 'crashed'; i++) {
      if (s.run.ageS > 0.05) s.run.position.set(0, 2, -55);
      s.step(NEUTRAL_CONTROLS, 1 / 60);
    }
    expect(s.view.hit.value?.id).toBe(site.id);
    expect(s.impactHit?.id).toBe(site.id);
    expect(s.view.targetBonus.value).toBe(practice ? 0 : site.reward);
    expect(s.view.report.value).toBeTruthy();
    expect(s.view.hasGhost.value).toBe(!practice);
    expect(ui.screen.value).toBe('flight');
    const total = s.view.earned.value;
    expect(s.view.career.value.cash).toBe(total);
    if (practice) expect(total).toBe(0);
    for (let i = 0; i < 500; i++) {
      s.step(NEUTRAL_CONTROLS, 1 / 60);
      s.presentationDelta(1 / 30, true);
    }
    expect(ui.screen.value).toBe('crashed');
    expect(s.impactHit).toBeNull();
    expect(s.view.hit.value?.id).toBe(site.id);
    expect(s.view.earned.value).toBe(total);
    const props = {
      view: s.view,
      units: 'metric' as const,
      actions: ui,
      results: true,
      overloaded: false,
      shockwave: false,
    };
    render(<Garage {...props} />);
    expect(screen.getByText(/Tank/)).toBeTruthy();
    expect(screen.queryByText('Target +$180') !== null).toBe(!practice);
    const summary = screen.getByRole('region', { name: 'Flight complete' });
    expect(summary.textContent).toContain('Top speed');
    expect(summary.textContent).toContain('Peak altitude');
    expect(summary.querySelector('svg')).toBeNull();
    expect(screen.queryByRole('slider', { name: 'Flight time' })).toBeNull();
    ui.restart();
    expect(s.view.hit.value).toBeNull();
    expect(s.view.targetBonus.value).toBe(0);
    expect(s.view.earned.value).toBe(0);
    s.dispose();
  },
);
it('retires hits on retry and reload, advancing in course order even after a different selection', () => {
  const ui = createUiStateStore();
  const hud = createHudStore();
  const radar = { ...site, ...TARGETS[1]!, x: 200 };
  const layout = { ...world, targets: [site, radar] };
  const s = createArcSession(layout, ui, hud.publish);
  ui.openGarage();
  s.view.selectTarget(1);
  ui.play();
  s.view.launch();
  s.step(NEUTRAL_CONTROLS, 1 / 60);
  s.run.position.set(0, 2, -55);
  s.step(NEUTRAL_CONTROLS, 1 / 60);
  expect(s.view.hit.value).toBe(site);
  expect(s.view.targets).toEqual([radar]);
  expect(s.view.targets[s.view.selected.value]).toBe(radar);
  expect(s.view.targetBonus.value).toBe(180);
  hud.publish(s.run.hud());
  expect(hud.phase.value).toBe('crashed');
  for (let i = 0; i < 500; i++) s.presentationDelta(1 / 30, true);
  ui.restart();
  expect(hud.phase.value).toBe('prelaunch');
  expect(hud.speedMps.value).toBe(0);
  expect(s.view.targets[s.view.selected.value]).toBe(radar);
  s.view.launch();
  s.step(NEUTRAL_CONTROLS, 1 / 60);
  s.run.position.set(0, 2, -55);
  s.step(NEUTRAL_CONTROLS, 1 / 60);
  expect(s.run.hit).toBeNull();
  expect(s.run.phase).not.toBe('crashed');
  s.dispose();
  const reloaded = createArcSession(layout, createUiStateStore());
  expect(reloaded.view.targets).toEqual([radar]);
  reloaded.dispose();
});

it('advances from an unselected hit, wraps the last ID and restores career clears after practice', () => {
  const ui = createUiStateStore();
  const radar = { ...site, ...TARGETS[1]!, x: 200 };
  const last = { ...site, ...TARGETS[9]!, x: 400 };
  const layout = { ...world, targets: [site, radar, last] };
  const s = createArcSession(layout, ui);
  ui.openGarage();
  ui.play();
  for (const [prop, next] of [
    [radar, last],
    [last, site],
  ] as const) {
    s.view.launch();
    s.step(NEUTRAL_CONTROLS, 1 / 60);
    s.run.position.set(prop.x, 2, prop.z);
    s.step(NEUTRAL_CONTROLS, 1 / 60);
    expect(s.view.hit.value).toBe(prop);
    expect(s.view.targets[s.view.selected.value]).toBe(next);
    expect(s.view.targetBonus.value).toBe(prop.reward);
    for (let i = 0; i < 100; i++) s.presentationDelta(1 / 30, true);
    if (prop === radar) ui.restart();
  }
  const saved = s.view.career.value;
  expect(s.view.setUnlimitedFuel(true)).toBe(true);
  expect(s.view.targets).toEqual(layout.targets);
  expect(s.completedIds.value).toEqual([2, 10]);
  ui.restart();
  expect(s.completedIds.value).toEqual([]);
  ui.pause();
  ui.toMenu();
  ui.openGarage();
  expect(s.view.targets).toEqual([site]);
  expect(s.completedIds.value).toEqual([2, 10]);
  expect(s.view.career.value).toEqual(saved);
  s.dispose();
});

it('keeps practice clears temporary and displays a finished course instead of stale buttons', () => {
  const ui = createUiStateStore();
  const s = createArcSession(world, ui);
  ui.openGarage();
  s.view.setTestUpgrades(true);
  ui.play();
  s.view.launch();
  s.step(NEUTRAL_CONTROLS, 1 / 60);
  s.run.position.set(0, 2, -55);
  s.step(NEUTRAL_CONTROLS, 1 / 60);
  for (let i = 0; i < 500; i++) s.presentationDelta(1 / 30, true);
  expect(s.view.targets).toHaveLength(0);
  render(<Garage view={s.view} units="metric" actions={ui} results overloaded={false} shockwave={false} />);
  fireEvent.click(screen.getByRole('button', { name: 'Workshop' }));
  fireEvent.click(screen.getByRole('button', { name: /^Targets/i }));
  expect(screen.getByText(/All targets cleared/i)).toBeTruthy();
  expect(s.view.setTestUpgrades(false)).toBe(true);
  expect(s.view.targets).toEqual([site]);
  expect(s.view.earned.value).toBe(0);
  s.dispose();
});

it.each([
  { ids: [1, 2], cash: 220 },
  { ids: TARGETS.map((t) => t.id), cash: 0 },
])('reopens the course at Tank on confirmed garage reset (%j)', ({ ids, cash }) => {
  const ui = createUiStateStore();
  const targets = TARGETS.map((t) => ({ ...site, ...t }));
  const open = targets.filter((t) => !ids.includes(t.id));
  localStorage.setItem('missile-launcher:career:v1', JSON.stringify({ version: 2, cash, completedIds: ids }));
  const s = createArcSession({ ...world, targets }, ui);
  ui.openGarage();
  s.view.selectTarget(open.length - 1);
  s.marker.value = { x: 1, y: 2, direction: null, distance: 35 };
  render(<Garage view={s.view} units="metric" actions={ui} results={false} overloaded={false} />);
  const click = (name: RegExp) => fireEvent.click(screen.getByRole('button', { name }));
  click(/^Reset$/i);
  expect(screen.getByRole('heading', { name: /reset.*targets/i })).toBeTruthy();
  click(/^Cancel$/i);
  expect(s.view.targets).toEqual(open);
  expect(s.view.selected.value).toBe(Math.max(0, open.length - 1));
  click(/^Reset$/i);
  click(/^Reset$/i);
  expect(s.marker.value).toBeNull();
  expect(s.completedIds.value).toEqual([]);
  expect(s.view.targets).toEqual(targets);
  click(/^Targets/i);
  expect(screen.getByRole('button', { name: /Tank/, pressed: true })).toBeTruthy();
  click(/Ridge army truck/);
  click(/^Garage$/i);
  click(/^Undo reset$/i);
  expect(s.view.targets).toEqual(open);
  expect(s.view.selected.value).toBe(0);
  s.dispose();
});

it('offers targets and daily challenges while preserving the garage controls', () => {
  const ui = createUiStateStore();
  const s = createArcSession(world, ui);
  ui.openGarage();
  render(
    <Garage view={s.view} units="metric" actions={ui} results={false} overloaded={false} shockwave={false} />,
  );
  const click = (name: RegExp) => fireEvent.click(screen.getByRole('button', { name }));
  click(/^Targets/i);
  expect(screen.getByText('Tank')).toBeTruthy();
  expect(screen.getByText('$180')).toBeTruthy();
  click(/^Daily/i);
  expect(screen.getByText(/Daily challenges/i)).toBeTruthy();
  click(/^Garage$/i);
  expect(screen.getByRole('switch', { name: /best ghost/i })).toBeTruthy();
  s.dispose();
});
