import { readFileSync } from 'node:fs';
import { Mesh, MeshStandardMaterial, PerspectiveCamera, Vector3 } from 'three/webgpu';
import { padInView } from './apron';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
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
  const data = readFileSync('public/assets/models/' + file + '.glb');
  return (await new GLTFLoader().parseAsync(Uint8Array.from(data).buffer, '')).scene;
}
it('retains the shared animation hierarchy under the decorative livery', async () => {
  const art = await model('tomahawk');
  for (const id of VEHICLE_MODELS.missile.requiredNodes) expect(art.getObjectByName(id)).toBeTruthy();
  expect(art.getObjectByName('racing_07')).toBeTruthy();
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
