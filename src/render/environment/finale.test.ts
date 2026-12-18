import { Raycaster, Vector3, Mesh, Scene, type MeshBasicNodeMaterial } from 'three/webgpu';
import { vi } from 'vitest';
import { SHIELD_RADIUS, ZONE_RADIUS, type Finale } from '@/config/finale';
import { sampleHeight } from '@/sim/world/heightfield';
import { HORIZONTAL_SCALE } from '@/sim/world/distance-world';
import { TARGETS } from '@/config/target-course';
import { createFinaleView } from './finale';

const base = { ...TARGETS.at(-1)!, x: 0, y: 630, z: -2450, range: 20000 };
const zone = { ...base, y: 280, z: 311 };
const goal: Finale = { base, zone, active: true, armed: false };

it('shows the shield on approach, reserving the ground marking for the active objective', () => {
  const scene = new Scene();
  const view = createFinaleView(scene);
  view.update(undefined, true);
  const meshes = () => {
    const found: Mesh[] = [];
    scene.traverseVisible((item) => {
      if (item instanceof Mesh) found.push(item);
    });
    return found;
  };
  expect(meshes()).toHaveLength(0);
  view.update({ ...goal, active: false }, true);
  expect(meshes()).toHaveLength(1);
  const [shield] = meshes();
  expect(shield!.position.toArray()).toEqual([base.x, base.y, base.z]);
  shield!.geometry.computeBoundingSphere();
  expect(shield!.geometry.boundingSphere?.radius).toBeCloseTo(SHIELD_RADIUS, 2);
  view.update(goal, true);
  expect(meshes()).toHaveLength(2);
  for (const mesh of meshes()) {
    const m = mesh.material as MeshBasicNodeMaterial;
    expect(m.transparent).toBe(true);
    expect(m.depthWrite).toBe(false);
    expect(m.opacityNode).toBeTruthy();
  }
  view.update(goal, false);
  expect(meshes()).toHaveLength(0);
  view.update(goal, true);
  view.update(undefined, true);
  expect(meshes()).toHaveLength(0);
  view.dispose();
  expect(scene.children).toHaveLength(0);
});

it('drapes the complete zone over the terrain once and releases all render resources', () => {
  const scene = new Scene();
  const ground = vi.fn((x: number, z: number) => 280 + 0.5 * x - 0.13 * z);
  const view = createFinaleView(scene, ground);
  view.update({ ...goal, active: false }, true);
  expect(ground).not.toHaveBeenCalled();
  view.update(goal, true);
  const surface = scene.getObjectByName('finale-zone') as Mesh;
  const vertices = surface.geometry.getAttribute('position');
  expect(vertices.count).toBeLessThan(1000);
  surface.geometry.computeBoundingBox();
  const bounds = surface.geometry.boundingBox!;
  for (const axis of ['x', 'z'] as const) {
    expect(bounds.min[axis] + surface.position[axis]).toBeLessThanOrEqual(zone[axis] - ZONE_RADIUS);
    expect(bounds.max[axis] + surface.position[axis]).toBeGreaterThanOrEqual(zone[axis] + ZONE_RADIUS);
  }
  const samples = ground.mock.calls.length;
  for (let i = 0; i < vertices.count; i++) {
    const y = ground.getMockImplementation()!(
      vertices.getX(i) + surface.position.x,
      vertices.getZ(i) + surface.position.z,
    );
    const lift = vertices.getY(i) + surface.position.y - y;
    expect(lift).toBeGreaterThan(0);
    expect(lift).toBeLessThan(1);
  }
  view.update({ ...goal, armed: true }, true);
  expect(ground).toHaveBeenCalledTimes(samples);
  const disposed = vi.fn();
  scene.traverse((o) => {
    if (o instanceof Mesh) {
      o.geometry.addEventListener('dispose', disposed);
      o.material.addEventListener('dispose', disposed);
    }
  });
  view.dispose();
  expect(disposed).toHaveBeenCalledTimes(4);
});

it('shows the paint from above across both halves of a folded terrain cell', () => {
  const cellSizeM = 10 * HORIZONTAL_SCALE;
  const grid = {
    cellSizeM,
    halfExtentM: cellSizeM,
    cellsPerSide: 2,
    verticesPerSide: 3,
    heights: new Float32Array([0, 0, 0, 0, 100, 0, 0, 0, 0]),
    interpolation: 'triangles' as const,
  };
  const scene = new Scene();
  const floor = (x: number, z: number) => sampleHeight(grid, x, z);
  const view = createFinaleView(scene, floor);
  view.update({ ...goal, zone: { ...zone, x: 21, z: -42 } }, true);
  const surface = scene.getObjectByName('finale-zone')!;
  surface.updateMatrixWorld();
  for (const [x, z] of [
    [15, 39],
    [38, 12],
    [28, 28],
  ] as const) {
    const ray = new Raycaster(new Vector3(x, 200, z), new Vector3(0, -1, 0));
    expect(ray.intersectObject(surface)[0]?.point.y).toBeCloseTo(floor(x, z) + 0.45, 3);
  }
  view.dispose();
});
