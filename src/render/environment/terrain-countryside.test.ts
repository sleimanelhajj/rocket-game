import { sampleField, woodlandCover } from './terrain-countryside';
import { BufferGeometry, OrthographicCamera, PerspectiveCamera } from 'three/webgpu';
import { cullRange, rangeInView, rangeMeshData } from './highland-sky-range';
import { civilianPlots } from './civilian-plots';
import { plotBins } from './terrain-land-use';

it('keeps the exact district centres throughout every clearing', () => {
  const bins = plotBins();
  const { data, width, height } = bins.image;
  for (const { x, z, bend, kind } of civilianPlots) {
    if (kind === 'wind') continue;
    for (const dx of [-191, 0, 191])
      for (const dz of [-255, 0, 255]) {
        const i = Math.floor((x + dx) / 512) + width / 2;
        const j = Math.floor((z + dz) / 512) + height / 2;
        const k = (j * width + i) * 4;
        expect(Array.from(data!.slice(k, k + 4))).toEqual([x, z, bend, 1]);
      }
  }
  bins.dispose();
});

it('culls unseen sectors without gaps through the azimuth seam, and restores the full overhead view', () => {
  const mesh = new BufferGeometry();
  const camera = new PerspectiveCamera(50, 16 / 9, 0.1, 30000);
  const total = 1024 * 96 * 6;
  camera.lookAt(1, 0, 0);
  camera.updateMatrixWorld();
  cullRange(mesh, camera);
  expect(mesh.drawRange.count).toBeLessThan(total / 3);
  expect(mesh.drawRange.start).toBeLessThan(total);
  expect(mesh.drawRange.start + mesh.drawRange.count).toBeGreaterThan(total);
  expect(mesh.drawRange.start + mesh.drawRange.count).toBeLessThanOrEqual(1.5 * total);
  camera.position.y = 8000;
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  expect(rangeInView(camera)).toBe(true);
  cullRange(mesh, camera);
  expect(mesh.drawRange).toEqual({ start: 0, count: total });
  mesh.dispose();
});

it('skips steep views clear of the range and restores the horizon on a camera change', () => {
  const mesh = new BufferGeometry();
  const camera = new PerspectiveCamera(50, 16 / 9, 0.1, 3600);
  function triangles(degrees: number, roll = 0) {
    camera.rotation.set((degrees * Math.PI) / 180, 0, roll, 'YXZ');
    camera.updateMatrixWorld();
    if (!rangeInView(camera)) return 0;
    cullRange(mesh, camera);
    return mesh.drawRange.count / 3;
  }
  expect(triangles(0)).toBe(49152);
  expect(triangles(-38)).toBe(0);
  expect(triangles(-38, Math.PI / 2)).toBeGreaterThan(0);
  expect(triangles(-25)).toBeGreaterThan(0);
  expect(triangles(-90)).toBe(0);
  expect(triangles(90)).toBe(0);
  expect(triangles(0)).toBe(49152);
  camera.setViewOffset(1600, 900, 0, -500, 1600, 900);
  expect(triangles(-40)).toBeGreaterThan(0);
  camera.projectionMatrix.elements[5] = 0;
  expect(triangles(-90)).toBe(196608);
  camera.clearViewOffset();
  camera.projectionMatrix.elements[4] = 0.25;
  expect(triangles(-90)).toBe(196608);
  cullRange(mesh, new OrthographicCamera());
  expect(mesh.drawRange.count / 3).toBe(196608);
  mesh.dispose();
});

it('separates connected woodland and farm clearings throughout Distance Run', () => {
  let interior = 0;
  let trees = 0;
  let open = 0;
  for (let x = -49150; x < 49150; x += 450.5) {
    for (let z = -49000; z < 49000; z += 823.5) {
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
