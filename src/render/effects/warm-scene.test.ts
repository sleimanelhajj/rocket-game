import { Group, Mesh, PointLight } from 'three/webgpu';
import { warmScene } from './warm-scene';

it('makes the actual dormant draws compilable without firing an event and restores them even if compilation fails', async () => {
  const parent = new Group(),
    m = new Mesh(),
    light = new PointLight();
  parent.visible = false;
  m.visible = false;
  m.count = 0;
  light.visible = false;
  parent.add(m, light);
  let seen = false;
  await expect(
    warmScene([parent], async () => {
      seen = m.visible && parent.visible && m.count === 2 && !m.frustumCulled && !light.visible;
      throw Error('test');
    }),
  ).rejects.toThrow('test');
  expect(seen).toBe(true);
  expect(m.visible || parent.visible).toBe(false);
  expect(m.count).toBe(0);
  expect(m.frustumCulled).toBe(true);
});

it('prepares the campaign pose, terrain and course in that order before compiling any draws', async () => {
  const calls: string[] = [];
  const { warmPad } = await import('./warm-scene');
  const prepare = () => {
    calls.push('prepare');
    return Promise.resolve();
  };
  await warmPad(
    {
      frame: () => calls.push('pose'),
      terrain: () => calls.push('terrain'),
      course: () => calls.push('course'),
    },
    [],
    prepare,
  );
  expect(calls).toEqual(['pose', 'terrain', 'course', 'prepare']);
});
