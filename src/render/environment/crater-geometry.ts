import { Float32BufferAttribute, type BufferGeometry } from 'three/webgpu';
import { bowlDepth, type Crater } from '@/sim/world/craters';
import { depositSource } from './terrain-surface';

// Longest-edge bisection leaves the original triangle plane intact outside
// the bowl. Interpolate all terrain channels before displacing the surface.
export function carve(g: BufferGeometry, bowls: readonly Crater[]) {
  if (!bowls.length) return;
  const channels = Object.entries(g.attributes).map(([name, a]) => ({
    name,
    size: a.itemSize,
    values: Array.from(a.array),
  }));
  const channel = (name: string) => channels.find((c) => c.name === name)?.values;
  const p = channel('position')!;
  const x = (i: number) => p[3 * i]!;
  const z = (i: number) => p[3 * i + 2]!;
  const len = (a: number, b: number) => (x(a) - x(b)) ** 2 + (z(a) - z(b)) ** 2;
  const indices: number[] = [];
  function split(a: number, b: number, c: number) {
    const ab = len(a, b),
      bc = len(b, c),
      ca = len(c, a);
    const longest = Math.max(ab, bc, ca);
    const minX = Math.min(x(a), x(b), x(c)),
      maxX = Math.max(x(a), x(b), x(c));
    const minZ = Math.min(z(a), z(b), z(c)),
      maxZ = Math.max(z(a), z(b), z(c));
    for (const bowl of bowls) {
      const r = bowl.radius;
      if (
        longest <= (r * r) / 16 ||
        bowl.x + r < minX ||
        bowl.x - r > maxX ||
        bowl.z + r < minZ ||
        bowl.z - r > maxZ
      )
        continue;
      if (longest === bc) [a, b, c] = [b, c, a];
      else if (longest === ca) [a, b, c] = [c, a, b];
      const mid = p.length / 3;
      for (const { values, size } of channels)
        for (let j = 0; j < size; j++) values.push((values[a * size + j]! + values[b * size + j]!) * 0.5);
      split(a, mid, c);
      split(mid, b, c);
      return;
    }
    indices.push(a, b, c);
  }
  const id = (i: number) => g.index?.getX(i) ?? i;
  const count = g.index?.count ?? g.getAttribute('position').count;
  for (let i = 0; i < count; i += 3) split(id(i), id(i + 1), id(i + 2));

  const normal = channel('normal')!,
    color = channel('color'),
    burn = channel('burn');
  for (let i = 0; i < p.length / 3; i++) {
    let depth = 0,
      dominant: Crater | undefined;
    for (const bowl of bowls) {
      const d = bowlDepth(bowl, x(i), z(i));
      if (d > depth) {
        depth = d;
        dominant = bowl;
      }
    }
    if (!dominant) continue;
    const k = 3 * i;
    p[k + 1] = p[k + 1]! - depth;
    const shade = 0.78 * Math.sqrt(depth / dominant.depth);
    if (burn) burn[i] = shade;
    if (color) for (let j = k; j < k + 3; j++) color[j] = color[j]! * (1 - shade);
    const slope = (4 * Math.sqrt(depth * dominant.depth)) / dominant.radius ** 2;
    const ny = normal[k + 1]!;
    const nx = normal[k]! - ny * slope * (x(i) - dominant.x);
    const nz = normal[k + 2]! - ny * slope * (z(i) - dominant.z);
    const mag = Math.hypot(nx, ny, nz) || 1;
    normal[k] = nx / mag;
    normal[k + 1] = ny / mag;
    normal[k + 2] = nz / mag;
  }
  for (const { name, values, size } of channels)
    g.setAttribute(name, new Float32BufferAttribute(values, size));
  g.setIndex(indices);
  // The streamed deposit updater expects an unrefined rectangular grid.
  depositSource.delete(g);
  g.computeBoundingSphere();
  g.computeBoundingBox();
}
