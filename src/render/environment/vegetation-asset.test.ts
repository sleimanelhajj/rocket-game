// Validates the shipped Blender vegetation (docs/specs/vegetation.md §2, §7).
import { readFileSync, statSync } from 'node:fs';
import { VEGETATION_CONFIG } from '@/config/vegetation';
import { SCATTER_CONFIG } from '@/config/scatter';

interface Gltf {
  nodes: { name: string; mesh?: number }[];
  meshes: { primitives: { indices: number; material: number; attributes: Record<string, number> }[] }[];
  accessors: { count: number }[];
  materials: { name: string; alphaMode?: string; doubleSided?: boolean }[];
}
const path = 'public' + VEGETATION_CONFIG.modelUrl;
const buf = readFileSync(path);
const jsonLen = buf.readUInt32LE(12);
const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8')) as Gltf;
const node = (name: string) => gltf.nodes.find((n) => n.name === name);
const tris = (name: string) =>
  gltf.meshes[node(name)!.mesh!]!.primitives.reduce((s, p) => s + gltf.accessors[p.indices]!.count / 3, 0);

const BUDGET: Record<string, number> = {
  Tree_Pine: 3500,
  Tree_Broadleaf: 4000,
  Tree_Pine_Far: 12,
  Tree_Broadleaf_Far: 12,
  Tree_Pine_B: 3500,
  Tree_Broadleaf_B: 4000,
  Tree_Pine_B_Far: 12,
  Tree_Broadleaf_B_Far: 12,
  Bush_A: 300,
  Grass_A: 12,
  Rock_A: 80,
};

describe('vegetation-01.glb', () => {
  it('has distinctive alternate silhouettes with matching stand-ins', () => {
    for (const base of ['Tree_Pine', 'Tree_Broadleaf']) {
      expect(node(base + '_B')?.mesh).toBeDefined();
      expect(tris(base + '_B')).toBeGreaterThan(1000);
      expect(tris(base + '_B')).not.toBe(tris(base));
      expect(tris(base + '_B_Far')).toBe(12);
    }
  });
  it('has every node the game asks for', () => {
    const wanted = [
      ...SCATTER_CONFIG.kinds.flatMap((k) => [k.node, ...(k.farNode ? [k.farNode] : [])]),
      ...VEGETATION_CONFIG.groundCover.kinds.map((k) => k.node),
    ];
    for (const n of wanted) expect(node(n)?.mesh, n).toBeDefined();
  });

  it('stays within the triangle budgets', () => {
    for (const [name, max] of Object.entries(BUDGET)) {
      expect(tris(name), name).toBeLessThanOrEqual(max);
      expect(tris(name), name).toBeGreaterThan(0);
    }
    expect(tris('Tree_Pine')).toBeGreaterThan(1000); // a real tree, not a cone
    expect(tris('Tree_Broadleaf')).toBeGreaterThan(1000);
  });

  it('uses alpha-tested, double-sided foliage materials', () => {
    for (const name of ['veg_needles', 'veg_leaves', 'veg_grass', 'veg_tree_pine_far', 'veg_tree_broadleaf_far',
      'veg_tree_pine_b_far', 'veg_tree_broadleaf_b_far']) {
      const m = gltf.materials.find((x) => x.name === name);
      expect(m?.alphaMode, name).toBe('MASK');
      expect(m?.doubleSided, name).toBe(true);
    }
  });

  it('carries the sway vertex colour on all vegetation (not on rocks)', () => {
    for (const name of Object.keys(BUDGET).filter((n) => n !== 'Rock_A')) {
      for (const p of gltf.meshes[node(name)!.mesh!]!.primitives) expect(p.attributes.COLOR_0, name).toBeDefined();
    }
  });

  it('keeps the nine embedded foliage maps and geometry under 800 KB', () => {
    expect(statSync(path).size).toBeLessThanOrEqual(800000);
  });
});
