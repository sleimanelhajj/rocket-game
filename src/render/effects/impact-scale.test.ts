import { DEFAULT_CAREER } from '@/config/career';
import { impactStyle } from '@/config/effects';
import { createRng } from '@/core';
import { createBillows, sampleBillows, secondaryPulse } from './impact-billows';
import { TARGETS } from '@/config/target-course';

const eye = { x: 0, y: 100, z: 200 };
const style = (warhead: number, radius: number) => impactStyle({ ...DEFAULT_CAREER.levels, warhead, radius });

it('enlarges both the core and its rising plume on every upgrade, including radius-only runs', () => {
  for (let i = 1; i <= 40; i++) {
    expect(style(i, 0).scale).toBeGreaterThan(style(i - 1, 0).scale);
    expect(style(0, i).scale).toBeGreaterThan(style(0, i - 1).scale);
  }
  for (const level of [24, 32, 40]) {
    const { scale, reach } = style(level, level);
    const puffs = createBillows(createRng(10), undefined, scale);
    sampleBillows(puffs, 0.18, eye);
    expect(puffs.find((b) => b.core)!.size).toBeGreaterThan(0.54 * reach);
    sampleBillows(puffs, 0.95, eye);
    const dust = puffs.filter((b) => b.kind === 'dust');
    expect(Math.max(...dust.map((b) => b.y))).toBeGreaterThan(0.04 * reach);
    expect(Math.max(...dust.map((b) => Math.hypot(b.x, b.z)))).toBeGreaterThan(0.78 * reach);
  }
});

it('keeps the rising smoke visible after both a secondary burst and a collapse', () => {
  const scale = style(32, 32).scale;
  for (const model of ['Truck', 'Hangar']) {
    const site = { ...TARGETS.find((t) => t.model === model)!, x: 0, y: 0, z: 0, range: 0 };
    const puffs = createBillows(createRng(10), secondaryPulse(site, site), scale, 0, undefined, true);
    const crown = puffs.filter((b) => !b.secondary && b.crown);
    sampleBillows(puffs, 0.43, eye);
    expect(puffs.some((b) => !b.secondary && b.heat > 0.5 && b.alpha > 0.5)).toBe(true);
    sampleBillows(puffs, 1, eye);
    const first = Math.max(...crown.map((b) => b.y));
    sampleBillows(puffs, 2.87, eye);
    expect(crown.some((b) => b.heat === 0 && b.alpha > 0.35 && b.y > first + scale * 3)).toBe(true);
    expect(puffs.length).toBe(144);
  }
});

it('pins the hot core and dust origin to contact at maximum scale, independent of approach', () => {
  const at = { x: 4, y: 8, z: 2 };
  const pulse = secondaryPulse(at, { ...TARGETS[0]!, x: 24, y: 0, z: 2, range: 54 });
  const layers = [-1, 1].map((x) =>
    createBillows(createRng(14), pulse, style(40, 40).scale, -8, { x, y: 0, z: 0 }),
  );
  for (const puffs of layers) {
    const primary = puffs.find((b) => b.core && !b.secondary)!;
    for (const t of [0, 0.14, 0.4, 0.72]) {
      sampleBillows(puffs, t, eye);
      expect([primary.x, primary.z]).toEqual([0, 0]);
    }
  }
  const dust = (i: number) =>
    layers[i]!.filter((b) => b.kind === 'dust' && !b.secondary).map((b) => [b.x, b.z]);
  expect(dust(0)).toEqual(dust(1));
});

it('triples the equipped blast footprint', () => {
  const levels = { ...DEFAULT_CAREER.levels, radius: 40, warhead: 40 };
  expect(impactStyle(levels, true).reach).toBe(720);
  expect(impactStyle(levels, true).scale).toBe(3 * impactStyle(levels).scale);
});
