// Validates the shipped Blender vegetation (docs/specs/vegetation.md §2, §7).
import { readFileSync, statSync } from 'node:fs';
import { VEGETATION_CONFIG } from '@/config/vegetation';
import { SCATTER_CONFIG } from '@/config/scatter';

interface Gltf {
  nodes: { name: string; mesh?: number }[];
  meshes: { primitives: { indices: number; material: number; attributes: Record<string, number> }[] }[];
  accessors: { count: number }[];
  materials: {
    name: string;
    alphaMode?: string;
    doubleSided?: boolean;
    normalTexture?: unknown;
    pbrMetallicRoughness?: { metallicRoughnessTexture?: unknown };
  }[];
}
const path = 'public' + VEGETATION_CONFIG.modelUrl;
const buf = readFileSync(path);
const jsonLen = buf.readUInt32LE(12);
const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8')) as Gltf;
const node = (name: string) => gltf.nodes.find((n) => n.name === name);
const tris = (name: string) =>
  gltf.meshes[node(name)!.mesh!]!.primitives.reduce((s, p) => s + gltf.accessors[p.indices]!.count / 3, 0);

const forms = ['Tree_Pine', 'Tree_Broadleaf'].flatMap((base) =>
  ['', '_B', '_C', '_D', '_E', '_F'].map((suffix) => base + suffix),
);

describe('vegetation-02.glb', () => {
  it('has distinct branching meshes and matching side and overhead stand-ins', () => {
    const designs = new Set<number>();
    for (const name of forms) {
      expect(node(name)?.mesh, name).toBeDefined();
      designs.add(node(name)!.mesh!);
      expect(tris(name)).toBeGreaterThan(1000);
      expect(tris(name)).toBeLessThanOrEqual(8500);
      expect(tris(name + '_Far')).toBe(14);
    }
    expect(designs.size).toBe(forms.length);
    expect(tris('Tree_Pine_B')).not.toBe(tris('Tree_Pine'));
    expect(tris('Tree_Broadleaf_B')).not.toBe(tris('Tree_Broadleaf'));
  });
  it('has every node the game asks for', () => {
    const wanted = [
      ...SCATTER_CONFIG.kinds.flatMap((k) => [k.node, ...(k.farNode ? [k.farNode] : [])]),
      ...VEGETATION_CONFIG.groundCover.kinds.map((k) => k.node),
      'Grass_B',
      'Grass_C',
      'Grass_D',
      'Grass_Daisy',
      'Grass_Buttercup',
      'Fern_A',
      'Fern_B',
      'Bush_B',
      'Limb_A',
      'Limb_B',
      'Stump_A',
      'Stump_B',
      'Rock_B',
    ];
    for (const n of wanted) expect(node(n)?.mesh, n).toBeDefined();
  });

  it('includes scanned normals and roughness for trunks and mossy rock', () => {
    for (const name of ['veg_oak_bark', 'veg_pine_bark', 'veg_birch_bark', 'veg_stone']) {
      const m = gltf.materials.find((x) => x.name === name);
      expect(m?.normalTexture, name).toBeDefined();
      expect(m?.pbrMetallicRoughness?.metallicRoughnessTexture, name).toBeDefined();
    }
  });

  it('uses alpha-tested, double-sided foliage materials', () => {
    const cards = forms.flatMap((n) => ['veg_side_' + n + '_Far', 'veg_top_' + n + '_Far']);
    for (const name of ['veg_crown', 'veg_meadow', ...cards]) {
      const m = gltf.materials.find((x) => x.name === name);
      expect(m?.alphaMode, name).toBe('MASK');
      expect(m?.doubleSided, name).toBe(true);
    }
  });

  it('carries wind and crown exposure on each live plant and its stand-ins', () => {
    for (const { name, mesh } of gltf.nodes) {
      if (!/^(Grass|Bush|Fern|Tree)_/.test(name)) continue;
      for (const p of gltf.meshes[mesh!]!.primitives) expect(p.attributes.COLOR_0, name).toBeDefined();
    }
  });

  it('keeps the first load below 800 KB and provides village plants before the full library arrives', () => {
    const preview = 'public/assets/models/vegetation-preview.glb';
    expect(statSync(preview).size).toBeLessThanOrEqual(800000);
    const buffer = readFileSync(preview);
    const subset = JSON.parse(buffer.subarray(20, 20 + buffer.readUInt32LE(12)).toString('utf8')) as Gltf;
    const names = subset.nodes.map((n) => n.name);
    for (const n of [
      'Grass_A',
      'Bush_A',
      'Bush_B',
      'Rock_A',
      'Tree_Pine_Far',
      'Tree_Broadleaf_Far',
      'Tree_Broadleaf_B_Far',
      'Tree_Broadleaf_C_Far',
      'Tree_Broadleaf_E_Far',
    ])
      expect(names).toContain(n);
    expect(statSync(path).size).toBeLessThan(16000000);
  });
});
