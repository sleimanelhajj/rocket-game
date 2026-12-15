import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Texture } from 'three/webgpu';
import { refineHeroFinish } from './hero-finish';

function example() {
  const map = new Texture(),
    normalMap = new Texture(),
    packed = new Texture();
  const m = new MeshStandardMaterial({
    map,
    normalMap,
    aoMap: packed,
    roughnessMap: packed,
    metalnessMap: packed,
  });
  const root = new Group();
  root.add(new Mesh(new BoxGeometry(), m));
  return { root, m, map, normalMap, packed };
}

it('updates shared artwork without changing the hierarchy or replacing the material', async () => {
  const { root, m, map } = example();
  const copy = root.clone();
  const old = vi.spyOn(map, 'dispose');
  const stop = refineHeroFinish(root, async () => new Texture());
  await vi.waitFor(() => expect(m.map).not.toBe(map));
  expect((copy.children[0] as Mesh).material).toBe(m);
  expect(m.map?.flipY).toBe(false);
  expect(m.normalMap?.flipY).toBe(false);
  expect(m.aoMap).toBe(m.metalnessMap);
  expect(m.roughnessMap).toBe(m.metalnessMap);
  expect(old).toHaveBeenCalledOnce();
  stop();
});

it('retains the visible artwork on failure and disposes late maps after teardown', async () => {
  const { root, m, map, packed } = example();
  const late = new Texture();
  const release = vi.spyOn(late, 'dispose');
  const stop = refineHeroFinish(root, async (url) => {
    if (!url.endsWith('normal.webp')) throw Error('missing');
    return late;
  });
  stop();
  await vi.waitFor(() => expect(release).toHaveBeenCalledOnce());
  expect(m.map).toBe(map);
  expect(m.aoMap).toBe(packed);
});
