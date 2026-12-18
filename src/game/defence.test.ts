import { createDefence } from './defence';
import { createRaidView } from '@/render/environment/raid-view';
import { Mesh, Scene } from 'three/webgpu';
const world = { groundHeightAt: () => 10, launchPad: { x: 10, z: 20 }, seaLevel: 0, halfExtent: 100000 };
it('waits for launch, spaces approaches across retries and repairs only on the next launch', () => {
  const d = createDefence(world);
  d.tick(300, 0, true);
  expect(d.target).toBeUndefined();
  d.begin();
  d.tick(120, 0);
  d.begin();
  d.tick(59, 0);
  expect(d.target).toBeUndefined();
  d.tick(1, 0);
  expect(d.target?.model).toBe('Tank');
  expect(d.tick(32, 0)).toBe(false);
  expect(d.target).toBeUndefined();
  d.tick(208, 0);
  expect(d.target?.model).toBe('Apache');
  expect(d.incoming.peek()?.hull).toBe(66);
  expect(d.tick(32, 0)).toBe(false);
  d.tick(268, 0);
  expect(d.target?.model).toBe('Falcon');
  expect(d.tick(32, 0)).toBe(true);
  expect(d.target).toBeUndefined();
  expect(d.incoming.peek()?.hull).toBe(0);
  d.begin();
  expect(d.incoming.peek()).toBeNull();
  d.tick(148, 0);
  expect(d.incoming.peek()?.hull).toBe(100);
});
it('keeps incoming units moving while shopping and lets them pass without harm', () => {
  const d = createDefence(world);
  d.begin();
  for (const [i, wait] of [180, 240, 300].entries()) {
    d.tick(wait - (i ? 48 : 0), 4, true);
    expect(d.target?.model).toBe(['Tank', 'Apache', 'Falcon'][i]);
    const z = d.target?.z ?? Infinity;
    d.tick(2, 4, true);
    expect(d.target?.z).toBeGreaterThan(z);
    expect(d.incoming.peek()?.hull).toBe(100);
    expect(d.tick(46, 4, true)).toBe(false);
    expect(d.incoming.peek()).toBeNull();
  }
});
it('awards an interception once and repairs only once', () => {
  const d = createDefence(world);
  d.begin();
  d.tick(180, 0);
  d.tick(32, 0);
  d.tick(208, 0);
  expect(d.hit()).toBe(100);
  expect(d.hit()).toBe(0);
  d.begin();
  expect(d.target).toBeUndefined();
  d.tick(300, 0);
  expect(d.incoming.peek()?.hull).toBe(81);
  d.reset();
  expect(d.incoming.peek()).toBeNull();
  d.tick(300, 0, true);
  expect(d.target).toBeUndefined();
});
it('shares the loaded course tank without inheriting its world transform or visibility', () => {
  const d = createDefence(world);
  d.begin();
  d.tick(180, 0);
  const scene = new Scene(),
    view = createRaidView(scene),
    source = new Mesh();
  source.position.x = 300;
  source.name = 'course-prop-1';
  source.visible = false;
  view.update(d.target, 1, source);
  const copy = scene.getObjectByName('Tank') as Mesh;
  expect(copy?.visible).toBe(true);
  expect(copy.geometry).toBe(source.geometry);
  expect(copy.position.x).toBe(0);
  view.dispose();
});

it('fires three volleys, keeps its distance, and allows an interception between shots', () => {
  const d = createDefence(world);
  d.begin();
  d.tick(180, 0);
  d.tick(25, 0);
  expect(d.incoming.value?.firing).toBe(true);
  expect(d.incoming.value?.hull).toBe(100);
  const before = d.target!.range;
  d.tick(1.5, 0);
  expect(d.incoming.value?.hull).toBe(90);
  expect(d.target!.range).toBeGreaterThan(35);
  expect(d.target!.range).toBeLessThan(before);
  expect(d.hit()).toBe(55);
  d.tick(10, 0);
  expect(d.incoming.value).toBeNull();
});

it('shows a moving streak from the attacker only while firing', () => {
  const d = createDefence(world);
  d.begin();
  d.tick(180, 0);
  d.tick(25, 0);
  const scene = new Scene(),
    view = createRaidView(scene);
  const pad = { x: 10, y: 10, z: 20 };
  view.update(d.target, 25, new Mesh(), d.volley, pad);
  const streak = scene.getObjectByName('Raid tracer')!;
  expect(streak.visible).toBe(true);
  const z = streak.position.z;
  d.tick(0.5, 0);
  view.update(d.target, 25.5, undefined, d.volley, pad);
  expect(streak.position.z).toBeGreaterThan(z);
  d.tick(0.75, 0);
  view.update(d.target, 26.25, undefined, d.volley, pad);
  expect(streak.visible).toBe(false);
  expect(d.incoming.value?.hull).toBe(90);
  d.tick(3, 0);
  expect(d.incoming.value?.hull).toBe(79);
  d.tick(2.75, 0, true);
  expect(d.incoming.value).toBeNull();
  d.tick(208, 0);
  expect(d.incoming.value?.hull).toBe(79);
  view.dispose();
});
