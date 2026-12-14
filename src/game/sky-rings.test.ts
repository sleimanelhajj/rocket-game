// @vitest-environment jsdom
import { SkyRings } from './sky-rings';
import { createArcSession } from './arc-session';
import { createUiStateStore } from './stores';
import { NEUTRAL_CONTROLS } from '@/core';
import { createCareerStore } from './career';
it('follows the next ring and pays the same course only in career mode', () => {
  for (const practice of [true, false]) {
    localStorage.clear();
    const ui = createUiStateStore();
    const session = createArcSession(
      {
        groundHeightAt: () => 12,
        seaLevel: 0,
        halfExtent: 100000,
        launchPad: { heightM: 12, x: 0, z: 52000 },
      },
      ui,
    );
    ui.openGarage();
    session.view.trackRings?.();
    session.view.setTestUpgrades(practice);
    ui.play();
    session.view.launch();
    expect(session.view.ringTarget?.value?.id).toBe(1);
    for (let i = 0; i < 540; i++) session.step(NEUTRAL_CONTROLS, 1 / 60);
    expect(session.rings.score.value).toMatchObject({ count: 2, combo: 2, bonus: 8 });
    expect(session.view.ringTarget?.value?.id).toBe(3);
    expect(session.view.earned.value).toBe(practice ? 0 : Math.floor(session.run.distance * 0.1) + 8);
    expect(session.view.career.value.cash).toBe(session.view.earned.value);
    session.dispose();
  }
});
const game = () => new SkyRings({ x: 0, z: 0, heightM: 12 }, () => 12);
it('counts a swept crossing once and resets a chain on a miss', () => {
  const r = game();
  expect(r.gates).toHaveLength(12);
  function fly(index: number, dx = 0) {
    const g = r.gates[index]!;
    r.advance({ x: g.x + dx, y: g.y, z: g.z + 4 }, { x: g.x + dx, y: g.y, z: g.z - 4 });
  }
  fly(0);
  fly(0);
  expect(r.score.value.count).toBe(1);
  fly(1);
  fly(2);
  fly(3);
  expect(r.score.value.combo).toBe(3);
  fly(4, 900);
  expect(r.score.value.combo).toBe(0);
  fly(5);
  expect(r.score.value.combo).toBe(1);
  expect(r.score.value.count).toBe(5);
  r.reset();
  expect(r.score.value.bonus).toBe(0);
});
it('banks ring cash exactly once and never on abandonment', () => {
  localStorage.clear();
  const w = createCareerStore();
  w.begin();
  w.advance(12);
  const before = w.earned.value;
  w.finish({ ringBonus: 25 });
  w.finish({ ringBonus: 25 });
  expect(w.earned.value).toBe(before + 25);
  w.begin();
  w.finish();
  expect(createCareerStore().career.value.cash).toBe(before + 25);
});
