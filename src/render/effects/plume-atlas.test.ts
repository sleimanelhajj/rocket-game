// @vitest-environment jsdom
import { ImageLoader } from 'three/webgpu';
import { vec2 } from 'three/tsl';
import { createPlumeAtlas, plumeFrame } from './plume-atlas';

afterEach(() => vi.restoreAllMocks());

it('keeps a paused impact procedural when the sheet finishes decoding', async () => {
  let finish!: () => void;
  const decoded = new Promise<void>((resolve) => (finish = resolve));
  const image = new Image(3584, 3584);
  image.decode = () => decoded;
  const load = vi.spyOn(ImageLoader.prototype, 'loadAsync').mockResolvedValue(image);
  const atlas = createPlumeAtlas();
  const sample = atlas.sheet.sample(vec2(0));
  const adjacent = atlas.sheet.sample(vec2(0.5));
  expect(load.mock.instances[0]).toMatchObject({ priority: 'low' });
  expect(sample.value.image).toMatchObject({ width: 1, height: 1 });
  expect(sample.value.version).toBeGreaterThan(0);
  await Promise.resolve();
  atlas.start();
  expect(atlas.active.value).toBe(0);
  finish();
  await atlas.ready;
  expect(sample.value.image).toBe(image);
  expect(adjacent.value).toBe(sample.value);
  expect(sample.value.flipY).toBe(false);
  expect(sample.value.version).toBeGreaterThan(0);
  expect(atlas.active.value).toBe(0);
  atlas.start();
  expect(atlas.active.value).toBe(1);
  atlas.dispose();
});

it('ignores late loads after disposal', async () => {
  const image = new Image();
  image.decode = async () => {};
  vi.spyOn(ImageLoader.prototype, 'loadAsync').mockResolvedValue(image);
  const atlas = createPlumeAtlas();
  const pixel = atlas.sheet.value;
  atlas.dispose();
  await atlas.ready;
  expect(atlas.sheet.value).toBe(pixel);
});

it('keeps a valid sampler and procedural smoke when the sheet fails', async () => {
  vi.spyOn(ImageLoader.prototype, 'loadAsync').mockRejectedValue(new Error('offline'));
  const atlas = createPlumeAtlas();
  await expect(atlas.ready).resolves.toBeUndefined();
  atlas.start();
  expect(atlas.active.value).toBe(0);
  expect(atlas.sheet.value.image).toMatchObject({ width: 1, height: 1 });
  atlas.dispose();
});

it('holds a seeded clip through the entire shot without sampling its neighbour', () => {
  const clips = new Set<number>();
  for (let i = 0; i <= 100; i++) {
    const seed = i / 100;
    const first = plumeFrame(-1, seed);
    const clip = Math.floor(first / 64);
    clips.add(clip);
    expect(plumeFrame(0, seed)).toBe(first);
    const half = plumeFrame(0.5, seed);
    expect(half).toBeGreaterThan(first);
    expect(plumeFrame(2.5, seed)).toBeGreaterThan(half);
    expect(plumeFrame(0.5, seed)).toBe(half);
    expect(Math.ceil(plumeFrame(20, seed))).toBeLessThan((clip + 1) * 64);
  }
  expect(clips).toEqual(new Set([0, 1, 2, 3]));
});
