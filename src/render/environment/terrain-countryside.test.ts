import { sampleField, woodlandCover } from './terrain-countryside';
import { rangeMeshData } from './highland-sky-range';

it('separates connected woodland and farm clearings throughout Distance Run', () => {
  let interior = 0;
  let trees = 0;
  let open = 0;
  for (let x = -98300; x < 98300; x += 901) {
    for (let z = -98000; z < 98000; z += 1647) {
      const { edgeM, crop } = sampleField(x, z);
      const cover = woodlandCover(x, z);
      if (cover > 0.65) trees++;
      if (cover < 0.4 && crop > 0.23 && edgeM > 2) open++;
      if (edgeM > 5) {
        expect(sampleField(x + 1, z + 1).crop).toBe(crop);
        interior++;
      }
    }
  }
  expect(interior).toBeGreaterThan(15000);
  expect(open).toBeGreaterThan(6000);
  expect(trees).toBeGreaterThan(4000);
});

it('stitches every azimuth and draws the outer relief from far to near', () => {
  const mesh = rangeMeshData(48, 5);
  const points = mesh.getAttribute('position');
  const indices = mesh.getIndex()!;
  expect(indices.count).toEqual(48 * 5 * 6);
  for (let i = 0; i < indices.count; i += 3) {
    const a = indices.getX(i),
      b = indices.getX(i + 1),
      c = indices.getX(i + 2);
    const cross =
      (points.getZ(b) - points.getZ(a)) * (points.getX(c) - points.getX(a)) -
      (points.getX(b) - points.getX(a)) * (points.getZ(c) - points.getZ(a));
    expect(cross).toBeGreaterThan(0);
  }
  expect(indices.getX(47 * 6 + 2)).toBe(0);
  mesh.dispose();
});
