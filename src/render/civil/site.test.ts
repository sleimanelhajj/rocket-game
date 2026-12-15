import { Box3, Group, InstancedMesh, Mesh, Vector3 } from 'three/webgpu';
import { createCivilSite } from './site';

it('sets the central deck at the vehicle base and extends the terrain to the haze', () => {
  const site = createCivilSite();
  const deck = site.getObjectByName('Launch deck');
  const terrain = site.getObjectByName('Desert ground');

  expect(site).toBeInstanceOf(Group);
  expect(deck).toBeInstanceOf(Mesh);
  expect(terrain).toBeInstanceOf(Mesh);
  if (!(deck instanceof Mesh) || !(terrain instanceof Mesh)) return;

  const deckBounds = new Box3().setFromObject(deck);
  const center = deckBounds.getCenter(new Vector3());
  const groundBounds = new Box3().setFromObject(terrain);
  expect(center.x).toBeCloseTo(0);
  expect(center.z).toBeCloseTo(0);
  expect(deckBounds.max.y).toBeCloseTo(3);
  expect(groundBounds.min.x).toBeLessThanOrEqual(-2000);
  expect(groundBounds.max.z).toBeGreaterThanOrEqual(2000);
  expect(deck.castShadow).toBe(true);
  expect(terrain.receiveShadow).toBe(true);
});

it('batches the desert scatter and built structures within the color-pass budget', () => {
  const site = createCivilSite();
  let draws = 0;
  site.traverse((object) => {
    if (object instanceof Mesh) {
      draws += Array.isArray(object.material) ? object.geometry.groups.length : 1;
    }
  });

  expect(site.getObjectByName('Desert scrub')).toBeInstanceOf(InstancedMesh);
  expect(site.getObjectByName('Pad support steel')).toBeInstanceOf(InstancedMesh);
  expect(draws).toBeLessThanOrEqual(70);
});
