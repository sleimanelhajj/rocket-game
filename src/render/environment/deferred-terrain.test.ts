import { Mesh, MeshStandardNodeMaterial, Scene } from 'three/webgpu';
import { getGraphicsSettings } from '@/config/graphics';
import { ENVIRONMENT_CONFIG } from '@/config/environment';
import { createIslandWorld } from '@/sim/world';
import { createIslandEnvironment } from './island-environment';
import * as terrain from './terrain-material';

afterEach(() => vi.restoreAllMocks());

function setup() {
  const world = createIslandWorld({ ...ENVIRONMENT_CONFIG, cellsPerSide: 100 });
  const textures = {} as terrain.TerrainTextures;
  const load = vi.fn(async (): Promise<terrain.TerrainTextures | null> => textures);
  const material = vi.spyOn(terrain, 'createTexturedTerrainMaterial').mockReturnValue(new MeshStandardNodeMaterial());
  const dispose = vi.spyOn(terrain, 'disposeTerrainTextures').mockImplementation(() => {});
  const low = getGraphicsSettings('low', { vegetation: 'off' });
  const high = getGraphicsSettings('low', { terrainDetail: 'high', vegetation: 'off' });
  const env = createIslandEnvironment(new Scene(), world, low, undefined, { terrainTextures: load });
  return { env, load, dispose, material, textures, low, high };
}

it('skips the terrain atlas on Low, shares a pending request and respects the latest detail level', async () => {
  const { env, load, dispose, material, textures, low, high } = setup();
  await env.ready();
  expect(load).not.toHaveBeenCalled();
  env.setQuality(high);
  env.setQuality(low);
  env.setQuality(high);
  env.setQuality(low);
  await env.ready();
  expect(load).toHaveBeenCalledTimes(1);
  expect(material).not.toHaveBeenCalled();
  env.setQuality(high);
  expect(material).toHaveBeenCalledTimes(1);
  expect(load).toHaveBeenCalledTimes(1);
  env.dispose();
  expect(dispose).toHaveBeenCalledWith(textures);
});

it('upgrades the current material when the deferred load completes', async () => {
  const { env, high, material } = setup();
  env.setQuality(high);
  expect(material).not.toHaveBeenCalled();
  await env.ready();
  expect(material).toHaveBeenCalledTimes(1);
  env.dispose();
});

it('still raises geometry detail after a missing texture falls back to vertex colours', async () => {
  const { env, high, low, load, material } = setup();
  load.mockResolvedValue(null);
  const group = env.root.getObjectByName('terrain')!;
  const vertexCount = () =>
    group.children.reduce((sum, mesh) => sum + (mesh as Mesh).geometry.getAttribute('position').count, 0);
  const initial = vertexCount();
  env.setQuality(high);
  await env.ready();
  env.update({ x: 0, y: 0, z: 0 });
  expect(vertexCount()).toBeGreaterThan(initial);
  env.setQuality(low);
  env.update({ x: 0, y: 0, z: 0 });
  expect(vertexCount()).toBe(initial);
  expect(material).not.toHaveBeenCalled();
  env.dispose();
});

it('disposes late textures without rebuilding a destroyed scene', async () => {
  const { env, high, dispose, material, textures } = setup();
  env.setQuality(high);
  env.dispose();
  await env.ready();
  expect(material).not.toHaveBeenCalled();
  expect(dispose).toHaveBeenCalledExactlyOnceWith(textures);
});
