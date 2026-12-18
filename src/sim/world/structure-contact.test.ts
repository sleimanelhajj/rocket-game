import { civilianPlots, plotBuildings } from '@/config/civilian-sites';
import { createStructureContact } from './structure-contact';
const world = { source: 'authored', halfExtent: 50000, seaLevel: 0, groundHeightAt: () => 55 };
it('sweeps through an authored home regardless of quality, ignoring high flyovers and procedural terrain', () => {
  const contact = createStructureContact(world);
  const { x, z } = plotBuildings(civilianPlots[0]!)[0]!;
  const a = { x: x - 20, y: 58, z },
    b = { ...a, x: x + 20 };
  expect(contact(a, b)).toBeGreaterThan(0);
  expect(contact(a, b)).toBeLessThan(1);
  expect(contact({ ...a, y: 155 }, { ...b, y: 155 })).toBe(Infinity);
  expect(contact({ x, y: 59, z }, b)).toBe(0);
  expect(createStructureContact({ ...world, source: 'procedural' })(a, b)).toBe(Infinity);
  expect(createStructureContact({ ...world, halfExtent: 5000 })(a, b)).toBe(Infinity);
});
