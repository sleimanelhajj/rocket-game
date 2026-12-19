import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { type BufferAttribute, Group, Mesh, Scene, StaticDrawUsage, Vector3 } from 'three/webgpu';
import { createCityFractures, sceneryBreakup } from './city-fractures';
import { createCityView } from './city-view';
import { createSceneryImpact } from './scenery-impact';
import { prepareBreakup, SETTLED } from './building-breakup';

async function fixture() {
  const { scene } = await new GLTFLoader().parseAsync(
    Uint8Array.from(readFileSync('public/assets/models/city.glb')).buffer,
    '',
  );
  const kit = new Group();
  const tower = scene.getObjectByName('Pinnacle') as Mesh;
  kit.add(tower, scene.getObjectByName('PinnacleFar')!, scene.getObjectByName('Pedestrian')!);
  return { kit, source: tower.geometry };
}

it('finishes a pending cut once, isolates simultaneous hits and leaves over-budget copies unallocated', async () => {
  const { kit, source } = await fixture();
  const pool = createCityFractures(kit, true, new Set(['Pinnacle']));
  const read = vi.spyOn(source.index!, 'getX');
  pool.advance();
  expect(read.mock.calls.length).toBeGreaterThan(0);
  expect(read.mock.calls.length).toBeLessThanOrEqual(3 * 64 * 3);
  const hq = sceneryBreakup(source, false, true)!;
  expect(read).toHaveBeenCalledTimes(source.index!.count);
  const second = sceneryBreakup(source, false, true)!;
  expect(read).toHaveBeenCalledTimes(source.index!.count);
  expect(sceneryBreakup(source, false, true, 1)).toBeUndefined();
  const pos = second.geometry.getAttribute('position');
  const before = Buffer.from(pos.array.slice().buffer);
  hq.update(2, 0, 0, 2, 80, 48);
  expect(before.equals(Buffer.from(pos.array.buffer))).toBe(true);
  hq.dispose();
  second.update(2, 0, 0, 2, 80, 48);
  expect(before.equals(Buffer.from(pos.array.buffer))).toBe(false);
  second.dispose();
  pool.dispose();
  read.mockClear();
  sceneryBreakup(source, false, true)!.dispose();
  expect(read).toHaveBeenCalledTimes(source.index!.count);
});

it('matches ordinary and headquarters geometry through forward playback, settlement and rewind', async () => {
  const { kit, source } = await fixture();
  const pool = createCityFractures(kit, true, new Set(['Pinnacle']));
  for (const hq of [false, true]) {
    const task = prepareBreakup(source, false, false, 'civilian', false, hq ? 'headquarters' : undefined);
    let current = task.next();
    while (!current.done) current = task.next();
    const reference = current.value;
    const cached = sceneryBreakup(source, false, hq)!;
    for (const age of [0.46, SETTLED, 0.23]) {
      for (const b of [reference, cached]) b.update(age, 0, 14, 2, 80, 48);
      for (const name of ['position', 'normal', 'color']) {
        const attribute = cached.geometry.getAttribute(name);
        const expected = reference.geometry.getAttribute(name);
        expect(Buffer.from(attribute.array.buffer).equals(Buffer.from(expected.array.buffer))).toBe(true);
        expect(attribute).toHaveProperty('usage', StaticDrawUsage);
      }
    }
    reference.dispose();
    cached.dispose();
  }
  pool.dispose();
});

it('keeps unreleased floors still and stops uploading stable colours and settled poses', async () => {
  const { kit, source } = await fixture();
  const pool = createCityFractures(kit, true, new Set(['Pinnacle']));
  const hq = sceneryBreakup(source, false, true)!;
  const versions = () =>
    ['position', 'normal', 'color'].map((key) => (hq.geometry.getAttribute(key) as BufferAttribute).version);
  hq.update(0.02, 0, 14);
  const early = versions();
  hq.update(0.15, 0, 14);
  expect(versions()).toEqual(early);
  hq.update(2.45, 0, 14);
  const late = versions();
  hq.update(2.6, 0, 14);
  expect(versions()[0]).toBeGreaterThan(late[0]!);
  expect(versions()[2]).toBe(late[2]);
  hq.update(SETTLED, 0, 14);
  const settled = versions();
  hq.update(Infinity, 0, 14);
  expect(versions()).toEqual(settled);
  hq.dispose();
  pool.dispose();
});

it('warms the loaded kit on approach and reuses the cuts for live, replay and saved rubble', async () => {
  const { kit, source } = await fixture();
  const site = {
    name: 'Block',
    x: 0,
    z: 0,
    radius: 300,
    roads: [],
    walkers: [],
    blocks: [],
    objects: [{ x: 0, y: 0, z: 0, yaw: 0, model: 'Pinnacle' }],
  };
  const scene = new Scene();
  const city = createCityView(scene, [site], async () => kit);
  const impact = createSceneryImpact(scene);
  const at = new Vector3(0, 48, 14);
  const far = new Vector3(0, 40, 6400);
  const reads = vi.spyOn(source.index!, 'getX');
  city.update(true, far, 1, 0.016);
  await Promise.resolve();
  city.update(false, far, 1, 0.016);
  expect(reads).not.toHaveBeenCalled();
  for (let i = 0; i < 200; i++) city.update(true, far, i, 0.016);
  expect(reads).toHaveBeenCalledTimes(source.index!.count);
  reads.mockClear();
  city.update(true, at, 2, 0);
  for (let i = 0; i < 2; i++) {
    city.impact(at, 80, 2);
    impact.start(at, 80, 2);
    impact.update(0.5);
    expect(scene.getObjectByName('impact-fragments')).toBeDefined();
    impact.reset();
    city.reset();
  }
  city.update(
    true,
    at,
    2,
    0,
    [],
    new Map([['0:0', { x: 0, y: 48, z: 14, radius: 18, power: 1, full: false }]]),
  );
  expect(scene.getObjectByName('Settled masonry')).toBeDefined();
  expect(reads).not.toHaveBeenCalled();
  city.dispose();
});
