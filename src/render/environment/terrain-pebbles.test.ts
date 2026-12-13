import { vi } from 'vitest';
import { BufferGeometry, Float32BufferAttribute, InstancedMesh, MeshBasicMaterial } from 'three/webgpu';
import { getGraphicsSettings } from '@/config/graphics';
import { ENVIRONMENT_CONFIG } from '@/config/environment';
import { createSandboxWorld } from '@/sim/world/sandbox-world';
import { createPebbleLayer } from './terrain-pebbles';

it('skips terrain queries above the riverbed ceiling and checks local height on return', () => {
  const base = createSandboxWorld({ ...ENVIRONMENT_CONFIG, halfExtentM: 600, cellsPerSide: 50, seaLevelM: 100 });
  base.heightfield.heights.fill(640);
  const groundHeightAt = vi.fn(base.groundHeightAt);
  const masks = { verticesPerSide: 51, flow: new Float32Array(51 ** 2).fill(1), deposit: new Float32Array(51 ** 2) };
  const layer = createPebbleLayer({ ...base, groundHeightAt, masks });
  const quality = getGraphicsSettings('ultra');
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([0, 0, 0], 3));
  const material = new MeshBasicMaterial();
  const models = new Map([['Rock_A', [{ geometry, material }]]]);
  try {
    for (let x = 0; x < 100; x++) layer.update({ x, y: 1000, z: 0 }, quality, models);
    expect(groundHeightAt).not.toHaveBeenCalled();
    expect(layer.group.visible).toBe(false);
    layer.update({ x: 100, y: 800, z: 0 }, quality, models);
    expect(groundHeightAt).toHaveBeenCalledOnce();
    expect(layer.group.visible).toBe(false);
    layer.update({ x: 100, y: 780, z: 0 }, quality, models);
    expect(layer.group.visible).toBe(true);
    expect((layer.group.children[0] as InstancedMesh).count).toBeGreaterThan(0);
  } finally {
    layer.dispose();
    geometry.dispose();
    material.dispose();
  }
});
