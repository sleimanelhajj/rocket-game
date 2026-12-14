import { Mesh, MeshStandardNodeMaterial, NoColorSpace, SRGBColorSpace } from 'three/webgpu';
import { ENVIRONMENT_CONFIG } from '@/config/environment';
import { createLaunchPadMarker } from './sky-water-pad';

it('keeps worn paint flush on the slab, with independent concrete relief and roughness', () => {
  const pad = createLaunchPadMarker({ x: 0, z: 2600, heightM: 12, flatRadiusM: 80 }, ENVIRONMENT_CONFIG);
  expect(pad.children).toHaveLength(1);
  const disc = pad.children[0] as Mesh;
  const mat = disc.material as MeshStandardNodeMaterial;
  const { map, normalMap } = mat;
  if (!map || !normalMap) throw new Error('Missing apron textures');
  expect(map.colorSpace).toBe(SRGBColorSpace);
  expect(normalMap.colorSpace).toBe(NoColorSpace);
  expect(normalMap.generateMipmaps).toBe(true);
  expect(normalMap.repeat.x).toBeCloseTo(10);
  expect(mat.roughnessNode).toBeTruthy();
  const { data, width } = map.image as { data: Uint8Array; width: number };
  const paint = (x: number) => 4 * (width * (width / 2) + Math.round((0.5 + x / 44) * width));
  const amber = paint(20.3);
  expect(data[amber]).toBeGreaterThan(data[amber + 2]! + 40);
  expect(data[amber + 3]).toBeLessThan(data[paint(10) + 3]!);
  const mean = (col: number) => {
    let sum = 0;
    for (let row = 175; row < 330; row++) sum += data[(row * width + col) * 4] ?? 0;
    return sum / 155;
  };
  const centre = mean(277);
  expect(mean(288)).toBeGreaterThan(centre * 0.75);
  expect(mean(288)).toBeLessThan(centre * 0.95);
  const release = [map, normalMap].map((t) => vi.spyOn(t, 'dispose'));
  mat.dispose();
  disc.geometry.dispose();
  release.forEach((spy) => expect(spy).toHaveBeenCalledOnce());
});
