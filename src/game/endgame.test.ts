import { expect, it } from 'vitest';
import { TARGETS, targetUnlocked, type CourseTarget } from '@/config/target-course';
import { finaleReady } from '@/config/finale';
import { coursePieces, targetPose } from '@/sim/world/target-course';
import { DEFAULT_CAREER } from '@/config/career';
import { baseIntegrity, recordBaseHit } from '@/sim/world/building-damage';

it('keeps the column, army base and fortress on Sarmat', () => {
  expect(TARGETS).toHaveLength(23);
  expect(TARGETS.slice(14, 17).map((t) => t.id)).toEqual([7, 44, 24]);
  expect(TARGETS.slice(-4).map((t) => t.id)).toEqual([28, 42, 43, 30]);
  for (const t of TARGETS.slice(-3)) {
    expect(targetUnlocked({ ...DEFAULT_CAREER, vehicle: 3 }, t)).toBe(false);
    expect(targetUnlocked({ ...DEFAULT_CAREER, vehicle: 4 }, t)).toBe(true);
  }
  const c = DEFAULT_CAREER;
  expect(finaleReady({ ...c, vehicle: 4, levels: { ...c.levels, warhead: 40 } })).toBe(true);
});
it('shares one physical formation and keeps its spacing', () => {
  const t: CourseTarget = { ...TARGETS.find((s) => s.id === 42)!, x: 650, y: 10, z: -55, range: 10475 };
  const convoy = coursePieces([t]);
  expect(convoy).toHaveLength(5);
  expect(targetPose(convoy[0]!, 10).z).toBeGreaterThan(t.z);
  expect(new Set(convoy.map((p) => targetPose(p, 40).z)).size).toBe(5);
});
it('persists half a base and allows a single top-tier hit', () => {
  const p = { x: 650, y: 10, z: -420, radius: 100, power: 2 };
  const half = recordBaseHit(new Map(), p, 39);
  expect(baseIntegrity(half)).toBe(50);
  expect(baseIntegrity(recordBaseHit(half, p, 20))).toBe(0);
  expect(baseIntegrity(recordBaseHit(new Map(), p, 40))).toBe(0);
});
