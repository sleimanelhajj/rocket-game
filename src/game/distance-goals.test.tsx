// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { signal } from '@preact/signals';
import { createArcSession } from './arc-session';
import { createFlightPresentation } from './flight-presentation';
import { createHudStore, createUiStateStore } from './stores';
import { NEUTRAL_CONTROLS } from '@/core';
import { Garage } from '@/ui/screens/garage';
import { TARGETS } from '@/config/target-course';
const site = { ...TARGETS.find((t) => t.id === 1)!, x: 0, y: 0, z: -55, range: 55 };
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
it('persists only the career result', () => {
  const writes = vi.spyOn(Storage.prototype, 'setItem');
  const ui = createUiStateStore();
  const s = createArcSession(world, ui);
  ui.openGarage();
  ui.play();
  s.view.launch();
  for (let i = 0; i < 800 && s.run.phase !== 'crashed'; i++) s.step(NEUTRAL_CONTROLS, 1 / 60);
  const keys = writes.mock.calls.map(([key]) => key);
  expect(keys).toContain('missile-launcher:career:v1');
  expect(keys.some((key) => key.includes('ghost'))).toBe(false);
  expect(s.view.career.value.best).toBeGreaterThan(0);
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
    expect(s.view).not.toHaveProperty('hasGhost');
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
    expect(screen.queryByText('Target +$15') !== null).toBe(!practice);
    const summary = screen.getByRole('region', { name: 'Flight complete' });
    const details = summary.querySelector('details')!;
    expect(details).toBeTruthy();
    expect(details.open).toBe(false);
    expect(details.querySelector('summary')?.textContent).toContain('Distance');
    expect(details.querySelector('summary')?.textContent).not.toContain('Top speed');
    fireEvent.click(details.querySelector('summary')!);
    expect(details.open).toBe(true);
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
it('retires hits on retry and reload, ignoring attempts to skip the active objective', () => {
  const ui = createUiStateStore();
  const hud = createHudStore();
  const radar = { ...site, ...TARGETS.find((t) => t.id === 2)!, x: 200 };
  const layout = { ...world, targets: [site, radar] };
  const s = createArcSession(layout, ui, hud.publish);
  ui.openGarage();
  s.view.selectTarget(1);
  expect(s.view.selected.value).toBe(0);
  expect(s.view.targets).toEqual([site]);
  ui.play();
  s.view.launch();
  s.step(NEUTRAL_CONTROLS, 1 / 60);
  s.run.position.set(0, 2, -55);
  s.step(NEUTRAL_CONTROLS, 1 / 60);
  expect(s.view.hit.value).toBe(site);
  expect(s.view.targets).toEqual([radar]);
  expect(s.view.targets[s.view.selected.value]).toBe(radar);
  expect(s.view.targetBonus.value).toBe(site.reward);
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

it('resumes a completed 30-site career at the city vehicles and commanders and keeps replay free of new awards', () => {
  const completedIds = Array.from({ length: 30 }, (_, i) => i + 1);
  localStorage.setItem(
    'missile-launcher:career:v1',
    JSON.stringify({ version: 3, vehicle: 4, completedIds }),
  );
  const ui = createUiStateStore();
  const presentation = createFlightPresentation();
  const targets = TARGETS.map((t) => ({
    ...t,
    x: t.east,
    z: -t.north,
    y: 0,
    range: Math.hypot(t.east, t.north),
  }));
  const s = createArcSession({ ...world, targets }, ui, undefined, presentation);
  ui.openGarage();
  ui.play();
  for (const target of targets.filter((t) => t.id > 30 && t.id <= 40)) {
    expect(s.view.targets).toEqual([target]);
    presentation.reset();
    s.view.launch();
    s.step(NEUTRAL_CONTROLS, 1 / 60);
    presentation.record(s.run.snapshot(0), 0, false);
    s.run.position.set(target.x, 2, target.z);
    expect(s.step(NEUTRAL_CONTROLS, 1 / 60)).toBe('finished');
    presentation.record(s.run.snapshot(1), 1 / 60, true);
    expect(s.view.targetBonus.value).toBe(target.reward);
    for (let i = 0; i < 150; i++) s.presentationDelta(1 / 30, true);
    const cash = s.view.career.value.cash;
    s.view.startReplay();
    expect(presentation.advance(0.1)?.position.x).toBeCloseTo(target.x);
    expect(s.impactHit).toBeNull();
    expect(s.view.career.value.cash).toBe(cash);
    presentation.stopReplay();
    ui.restart();
  }
  expect(s.completedIds.value).toHaveLength(21);
  expect(s.completedIds.value).toContain(44);
  expect(s.completedIds.value).not.toContain(29);
  expect(s.view.targets.map((t) => t.id)).toEqual([42]);
  s.dispose();
});

it('places the active city marker at rubble height after collateral damage and isolates practice', () => {
  const goal = { ...site, ...TARGETS.find((t) => t.briefing === 'CityHQ')! };
  const damage = [['0:-550', { x: 0, y: 0, z: -55, full: true, radius: 65, power: 1.5 }]];
  localStorage.setItem(
    'missile-launcher:career:v1',
    JSON.stringify({ version: 4, mapRevision: 2, vehicle: 4, damage }),
  );
  const ui = createUiStateStore();
  const s = createArcSession({ ...world, targets: [goal] }, ui);
  ui.openGarage();
  expect(s.view.targets[0]?.size[1]).toBe(1.8);
  s.view.setUnlimitedFuel(true);
  expect(s.view.targets[0]?.size[1]).toBe(180);
  s.view.setUnlimitedFuel(false);
  expect(s.view.targets[0]?.size[1]).toBe(1.8);
  s.dispose();
});

it('blocks later sites in career and makes the whole course playable in practice', () => {
  const ui = createUiStateStore();
  const targets = TARGETS.slice(0, -1).map((target, i) => ({ ...site, ...target, x: i * 200 }));
  const s = createArcSession({ ...world, targets }, ui);
  ui.openGarage();
  const contact = (index: number) => {
    s.view.launch();
    s.step(NEUTRAL_CONTROLS, 1 / 60);
    s.run.position.set(targets[index]!.x, 2, -55);
    s.step(NEUTRAL_CONTROLS, 1 / 60);
  };
  ui.play();
  contact(1);
  expect(s.run.hit).toBeNull();
  expect(s.view.targetBonus.value).toBe(0);
  expect(s.view.targets).toEqual([targets[0]]);
  contact(0);
  expect(s.view.hit.value?.id).toBe(targets[0]!.id);
  expect(s.view.targetBonus.value).toBe(targets[0]!.reward);
  expect(s.view.targets).toEqual([targets[1]]);
  for (let i = 0; i < 120; i++) s.presentationDelta(1 / 30, true);
  const saved = s.view.career.value;
  expect(s.view.setUnlimitedFuel(true)).toBe(true);
  expect(s.view.targets).toEqual(targets);
  expect(s.completedIds.value).toEqual([targets[0]!.id]);
  s.view.selectTarget(targets.length - 1);
  expect(s.view.selected.value).toBe(targets.length - 1);
  ui.restart();
  expect(s.completedIds.value).toEqual([]);
  contact(targets.length - 1);
  expect(s.view.hit.value).toBeNull();
  expect(s.view.baseIntegrity?.value).toBe(50);
  expect(s.view.targets).toEqual(targets);
  for (let i = 0; i < 120; i++) s.presentationDelta(1 / 30, true);
  ui.restart();
  contact(targets.length - 1);
  expect(s.view.hit.value).toBe(targets.at(-1));
  expect(s.view.earned.value).toBe(0);
  expect(s.view.targetBonus.value).toBe(0);
  expect(s.view.targets).toEqual(targets.slice(0, -1));
  expect(s.view.selected.value).toBe(0);
  for (let i = 0; i < 120; i++) s.presentationDelta(1 / 30, true);
  ui.toMenu();
  ui.openGarage();
  expect(s.view.targets).toEqual([targets[1]]);
  expect(s.completedIds.value).toEqual([targets[0]!.id]);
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
  expect(screen.getByRole('button', { name: 'Workshop', pressed: true })).toBeTruthy();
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
])('reopens the course at Advance scout on confirmed garage reset (%j)', ({ ids, cash }) => {
  const ui = createUiStateStore();
  const targets = TARGETS.map((t) => ({ ...site, ...t }));
  const open = targets.filter((t) => !ids.includes(t.id) && !(ids.includes(1) && t.id === 41)).slice(0, 1);
  localStorage.setItem('missile-launcher:career:v1', JSON.stringify({ version: 3, cash, completedIds: ids }));
  const s = createArcSession({ ...world, targets }, ui);
  ui.openGarage();
  s.view.selectTarget(targets.length - 1);
  s.marker.value = { x: 1, y: 2, direction: null, distance: 35 };
  render(<Garage view={s.view} units="metric" actions={ui} results={false} overloaded={false} />);
  const click = (name: RegExp) => fireEvent.click(screen.getByRole('button', { name }));
  click(/^Reset$/i);
  expect(screen.getByRole('heading', { name: /reset.*targets/i })).toBeTruthy();
  click(/^Cancel$/i);
  expect(s.view.targets).toEqual(open);
  expect(s.view.selected.value).toBe(0);
  click(/^Reset$/i);
  click(/^Reset$/i);
  expect(s.marker.value).toBeNull();
  expect(s.completedIds.value).toEqual([]);
  expect(s.view.targets).toEqual([targets[0]]);
  click(/^Targets/i);
  expect(screen.getByRole('button', { name: /Advance scout/, pressed: true })).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Ridge army truck/ })).toBeNull();
  click(/^Garage$/i);
  click(/^Undo reset$/i);
  expect(s.view.targets).toEqual(open);
  expect(s.view.selected.value).toBe(0);
  s.dispose();
});

it('shows base health and distinguishes the Sarmat lock from completion', () => {
  const ui = createUiStateStore();
  const session = createArcSession(world, ui);
  const view = {
    ...session.view,
    targets: [{ ...site, id: 43 }],
    baseIntegrity: signal(50),
    outcome: signal('base'),
  };
  const props = { actions: ui, results: true, overloaded: false };
  const garage = render(<Garage view={view} units="metric" {...props} />);
  expect(screen.getByText('Base health 50%')).toBeTruthy();
  expect(screen.getByText('Base damaged')).toBeTruthy();
  garage.rerender(
    <Garage view={{ ...view, targets: [], waitingForSarmat: signal(true) }} units="metric" {...props} />,
  );
  expect(screen.getByText(/Unlock Sarmat/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /^Targets/i }));
  expect(screen.queryByText(/All targets cleared|campaign complete/i)).toBeNull();
  session.dispose();
});

function openWorkshop(vehicle: number, level: number, structure = 0) {
  const levels = {
    fuel: level,
    propulsion: level,
    controls: level,
    income: level,
    warhead: level,
    radius: level,
    structure,
  };
  localStorage.setItem(
    'missile-launcher:career:v1',
    JSON.stringify({ version: 4, vehicle, cash: 10000, levels }),
  );
  const ui = createUiStateStore();
  const session = createArcSession(world, ui);
  ui.openGarage();
  render(<Garage view={session.view} units="metric" actions={ui} results={false} overloaded={false} />);
  return session;
}

it('moves the next rocket meter on the first purchase before any track is maxed', () => {
  const session = openWorkshop(0, 0);
  const meter = screen.getByRole('meter', { name: 'Upgrades for Tomahawk' });
  expect(
    screen
      .getByRole('button', { name: 'Preview Fuel' })
      .querySelector('small')
      ?.classList.contains('ui-visually-hidden'),
  ).toBe(true);
  expect(screen.getByRole('navigation', { name: 'Upgrade categories' }).parentElement?.textContent).toContain(
    'Cash',
  );
  expect(screen.getByText('0/48 upgrades')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /^Upgrade Fuel/ }));
  expect(screen.getByText('1/48 upgrades')).toBeTruthy();
  expect(screen.getByText('0/6 tracks maxed')).toBeTruthy();
  expect(meter.getAttribute('aria-valuenow')).toBe('1');
  expect(meter.getAttribute('aria-valuemax')).toBe('48');
  session.dispose();
});

it.each([
  [1, 8, 0, '0/48 upgrades'],
  [2, 16, 1, '1/49 upgrades'],
  [3, 24, 1, '0/48 upgrades'],
  [4, 32, 1, null],
] as const)('counts only new levels on vehicle %i', (vehicle, level, structure, count) => {
  const session = openWorkshop(vehicle, level, structure);
  if (count) expect(screen.getByText(count)).toBeTruthy();
  else expect(screen.queryByRole('meter', { name: /^Upgrades for/ })).toBeNull();
  session.dispose();
});

it.each([2, 4, 6, 8, 10, 12])('previews quicker turns at Controls level %i', (level) => {
  const session = openWorkshop(level > 8 ? 1 : 0, level - 1);
  expect(screen.getByText(/Quicker turns/)).toBeTruthy();
  session.dispose();
});

it('offers targets without daily challenges while preserving the garage controls', () => {
  const ui = createUiStateStore();
  const s = createArcSession(world, ui);
  ui.openGarage();
  render(
    <Garage view={s.view} units="metric" actions={ui} results={false} overloaded={false} shockwave={false} />,
  );
  const click = (name: RegExp) => fireEvent.click(screen.getByRole('button', { name }));
  click(/^Targets/i);
  expect(screen.getByRole('button', { name: /Tank/ })).toBeTruthy();
  expect(screen.getByText('$15')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /^Daily/i })).toBeNull();
  click(/^Garage$/i);
  expect(screen.queryByText(/best ghost/i)).toBeNull();
  s.dispose();
});

it('keeps practice rubble between retries and out of the saved map', () => {
  const target = { ...site, ...TARGETS.find((t) => t.model === 'Barracks')! };
  const ui = createUiStateStore();
  const session = createArcSession({ ...world, targets: [target] }, ui);
  ui.openGarage();
  session.view.setTestUpgrades(true);
  session.view.setPracticeVehicle(4);
  ui.play();
  session.view.launch();
  session.step(NEUTRAL_CONTROLS, 1 / 60);
  session.run.position.set(0, 2, -55);
  expect(session.step(NEUTRAL_CONTROLS, 1 / 60)).toBe('finished');
  expect(session.damage.peek().get('target:' + target.id)?.full).toBe(true);
  for (let i = 0; i < 120; i++) session.presentationDelta(1 / 30, true);
  ui.restart();
  expect(session.damage.peek().size).toBe(1);
  expect(localStorage.getItem('missile-launcher:career:v1')).toBeNull();
  ui.pause();
  ui.toMenu();
  ui.openGarage();
  expect(session.damage.peek().size).toBe(0);
  session.dispose();
});

it('offers a confirmed 122mm restart from the report and restores the fleet and trees on undo', () => {
  const click = (name: RegExp) => fireEvent.click(screen.getByRole('button', { name }));
  const key = 'missile-launcher:career:v1';
  localStorage.setItem(key, JSON.stringify({ version: 4, vehicle: 4, cash: 280, levels: { fuel: 31 } }));
  const ui = createUiStateStore();
  const session = createArcSession(world, ui);
  ui.openGarage();
  ui.play();
  session.view.launch();
  session.step(NEUTRAL_CONTROLS, 1 / 60);
  session.run.position.set(site.x, 2, site.z);
  expect(session.step(NEUTRAL_CONTROLS, 1 / 60)).toBe('finished');
  for (let i = 0; i < 120; i++) session.presentationDelta(1 / 30, true);
  render(<Garage view={session.view} units="metric" actions={ui} results overloaded={false} />);
  click(/^Reset$/i);
  expect(screen.getByText(/122mm/, { selector: 'p' })).toBeTruthy();
  click(/^Reset$/i);
  expect(ui.screen.peek()).toBe('garage');
  expect(session.view.career.peek().vehicle).toBe(0);
  expect(session.treeStrikes.peek()).toHaveLength(0);
  expect(session.view.undoReset()).toBe(true);
  expect(session.view.career.peek().vehicle).toBe(4);
  expect(session.treeStrikes.peek()).toHaveLength(1);
  session.dispose();
});
