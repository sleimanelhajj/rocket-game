import { fortressPlan, interceptorPoint } from './fortress';
import { Vector3 } from 'three/webgpu';
import { SHIELD_RADIUS } from '@/config/finale';
it('fills the dome without putting apron structures outside the shield', () => {
  const slots = fortressPlan();
  expect(slots.filter((s) => s.model === 'Tank').length).toBeGreaterThanOrEqual(12);
  expect(slots.filter((s) => s.model.startsWith('Jet')).length).toBeGreaterThanOrEqual(12);
  expect(slots.filter((s) => s.model === 'Hangar').length).toBeGreaterThanOrEqual(4);
  const edge = Math.max(...slots.map((s) => Math.hypot(s.x, s.z)));
  expect(edge).toBeGreaterThan(SHIELD_RADIUS * 0.75);
  expect(edge).toBeLessThan(SHIELD_RADIUS * 0.95);
});
it('runs the interceptor from the base to the player during the scripted encounter', () => {
  const from = new Vector3(3, 100, 0),
    to = new Vector3(-9, 200, 975);
  expect(interceptorPoint(from, to, 0.1).distanceTo(to)).toBeGreaterThan(500);
  expect(interceptorPoint(from, to, 1).distanceTo(to)).toBeLessThan(0.01);
});
