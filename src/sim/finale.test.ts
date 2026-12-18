import { canEquip, insideShield, inZone } from '@/config/finale';
import { DEFAULT_CAREER } from '@/config/career';
it('requires the final vehicle and max warhead', () => {
  expect(canEquip({ ...DEFAULT_CAREER, vehicle: 3, levels: { ...DEFAULT_CAREER.levels, warhead: 40 } })).toBe(
    false,
  );
});
it('keeps the entire marked area outside the shield', () => {
  const base = { x: 0, y: 0, z: 0 },
    zone = { x: 0, z: 3000 };
  expect(insideShield(base, { x: 0, y: 1999, z: 0 })).toBe(true);
  expect(insideShield(base, { x: 0, y: 2001, z: 0 })).toBe(false);
  expect(insideShield(base, { x: 0, y: 0, z: 2450 })).toBe(false);
  expect(inZone(zone, { x: 0, z: 2450 })).toBe(true);
  expect(inZone(zone, { x: 0, z: 2449 })).toBe(false);
});
