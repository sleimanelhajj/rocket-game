import { readFileSync } from 'node:fs';
import { Mesh, MeshStandardMaterial, PerspectiveCamera, Vector3 } from 'three/webgpu';
import { padInView } from './apron';
import { readArtwork } from './asset-fixture';
import { VEHICLE_MODELS } from '@/config/missile-visuals';

it('drops the distant yard behind the chase view and restores its shadows on a reverse shot', () => {
  const camera = new PerspectiveCamera();
  const center = new Vector3(0, 3, 30);
  expect(padInView(camera, center)).toBe(false);
  camera.lookAt(center);
  expect(padInView(camera, center)).toBe(true);
  camera.position.z = 38;
  expect(padInView(camera, center)).toBe(true);
});

async function model(file: string) {
  return (await readArtwork('assets/models/' + file + '.glb')).scene;
}
it('retains the animation hierarchy and maps every surface of the Distance Run hero', async () => {
  const art = await model('tomahawk');
  for (const id of VEHICLE_MODELS.missile.requiredNodes) expect(art.getObjectByName(id)).toBeTruthy();
  let mapped = 0;
  art.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const g = o.geometry;
    expect(g.getAttribute('uv')?.count, o.name).toBe(g.getAttribute('position').count);
    expect(g.getAttribute('tangent')?.count, o.name).toBe(g.getAttribute('position').count);
    const m = o.material as MeshStandardMaterial;
    expect([m.map, m.normalMap, m.aoMap, m.roughnessMap, m.metalnessMap].every(Boolean), o.name).toBe(true);
    if (m.map && m.normalMap) {
      expect(m.map.colorSpace).toBe('srgb');
      expect(m.normalMap.colorSpace).toBe('');
      expect(m.roughnessMap).toBe(m.metalnessMap);
      mapped++;
    }
  });
  expect(mapped).toBeGreaterThan(0);
});
it('embeds three different full-resolution PNGs and keeps the source masks editable', () => {
  const data = readFileSync('public/' + VEHICLE_MODELS.missile.url);
  const end = 20 + data.readUInt32LE(12);
  const gltf = JSON.parse(data.toString('utf8', 20, end));
  expect(gltf.images).toHaveLength(3);
  const embedded: Buffer[] = [];
  function checkImage(image: Buffer) {
    expect(image.toString('ascii', 1, 4)).toBe('PNG');
    expect([image.readUInt32BE(16), image.readUInt32BE(20)]).toEqual([4096, 4096]);
  }
  for (const { bufferView } of gltf.images) {
    const { byteOffset = 0, byteLength } = gltf.bufferViews[bufferView];
    const start = end + 8 + byteOffset;
    embedded.push(data.subarray(start, start + byteLength));
  }
  const source = (name: string) => readFileSync('assets-src/textures/distance-hero/' + name + '.png');
  for (const name of ['base-color', 'normal', 'orm']) {
    const png = source(name);
    checkImage(png);
    expect(embedded.some((bytes) => bytes.equals(png)), name + ' is stale in the GLB').toBe(true);
  }
  for (const name of ['detail', 'markings']) checkImage(source(name));
});

it('ships standalone apron art and distinct rubber, paint and metal surfaces', async () => {
  const cart = await model('launcher-01');
  for (const id of VEHICLE_MODELS.launcher.requiredNodes) expect(cart.getObjectByName(id)).toBeTruthy();
  const art = await model('range-apron');
  const m = new Map<string, MeshStandardMaterial>();
  for (const root of [cart, art])
    root.traverse((o) => {
      if (o instanceof Mesh && o.material instanceof MeshStandardMaterial) m.set(o.material.name, o.material);
    });
  expect(m.get('Tyre')?.roughness).toBeGreaterThan(0.7);
  expect(m.get('Brushed alloy')?.metalness).toBeGreaterThan(0.6);
  expect(m.get('Marine enamel')?.metalness).toBeLessThan(0.5);
  expect(art.getObjectByName('yard')).toBeTruthy();
});
