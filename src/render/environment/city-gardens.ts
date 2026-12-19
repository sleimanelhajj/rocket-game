/** Pocket parks on unbuilt lots. See docs/specs/city-gardens.md. */
import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  type Group,
  type Scene,
} from 'three/webgpu';
import { CITY_LOT_X, CITY_LOT_Z, hasCity, type CitySite } from '@/config/city-sites';
import { TARGETS } from '@/config/target-course';
import { borrowVillagePlants } from './civilian-scenery';
import { plantTrees } from './tree-strikes';

export function addCityGardens(scene: Scene, parent: Group, site: CitySite): () => void {
  const centre = TARGETS.find((t) => hasCity(t.id) && t.name.startsWith(site.name + ' '));
  if (!site.objects.length || site.blocks?.length === 0) return () => {};
  const ground = site.objects[0]!.y;
  const objectives = centre
    ? TARGETS.filter((t) => Math.hypot(t.east - centre.east, t.north - centre.north) < 100)
    : [];
  // Project each trunk onto the line perpendicular to the approach from the pad.
  function openForPlanting(dx: number, dz: number) {
    return objectives.every((t) => {
      const x = centre!.east + dx - t.east,
        z = t.north - centre!.north + dz;
      return z < 0 || Math.abs(x * t.north + z * t.east) > Math.hypot(t.east, t.north) * (t.size[0] / 2 + 10);
    });
  }
  const positions: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  const tint = new Color();
  function strip(x: number, z: number, w: number, d: number, color: number) {
    const first = positions.length / 3;
    tint.setHex(color);
    for (const [u, v] of [
      [-1, -1],
      [-1, 1],
      [1, 1],
      [1, -1],
    ] as const) {
      positions.push(x + (u * w) / 2, ground + 0.16, z + (v * d) / 2);
      colors.push(tint.r, tint.g, tint.b);
    }
    indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  const trees: Matrix4[][] = [[], []];
  const grass = [0x768949, 0x647f4c, 0x819952, 0x708a52];
  let count = 0;
  for (const [row, dz] of CITY_LOT_Z.entries())
    for (const [col, dx] of CITY_LOT_X.entries()) {
      const x = site.x + dx,
        z = site.z + dz;
      if (site.blocks && !site.blocks.some((b) => Math.abs(b.dx - dx) < 54 && Math.abs(b.dz - dz) < 48))
        continue;
      if (site.objects.some((o) => o.x === x && o.z === z)) continue;
      if (
        site.roads.some((r) => Math.abs(x - r.x) < 17 + r.width / 2 && Math.abs(z - r.z) < 13 + r.depth / 2)
      )
        continue;
      const seed = (centre?.id ?? site.name.length) + row * 7 + col * 13 + col * row;
      const u = (seed % 5) - 2,
        v = (seed % 7) - 3;
      // Split the lawn around two gravel walks so no surfaces overlap at distance.
      strip(x + u, z, 2, 26, 0xcac0a5);
      for (const side of [-1, 1]) {
        const width = 16 - side * u;
        const cx = x + side * (17 - width / 2);
        strip(cx, z + v, width, 2, 0xcac0a5);
        for (const end of [-1, 1]) {
          const depth = 12 - end * v;
          const cz = z + end * (13 - depth / 2);
          strip(cx, cz, width, depth, grass[(seed + (side === end ? 1 : 0)) % 4]!);
          if (count >= 96 || (seed + side + end * 2) % 7 === 0) continue;
          const tx = cx + Math.sin(seed * end),
            tz = cz + Math.cos(seed * side);
          if (!openForPlanting(tx - site.x, tz - site.z)) continue;
          const angle = seed * 2.4 + side + end * 0.6;
          const scale = 0.65 + 0.14 * Math.sin(angle);
          trees[(seed + (side > 0 ? 1 : 0)) % 2]!.push(
            new Matrix4()
              .makeRotationY(angle)
              .multiply(new Matrix4().makeScale(scale, scale, scale))
              .setPosition(tx, ground + 0.08, tz),
          );
          count++;
        }
      }
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const lawn = new Mesh(geometry, new MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
  lawn.name = 'Pocket parks';
  lawn.receiveShadow = true;
  parent.add(lawn);
  const batches: InstancedMesh[] = [];
  let disposed = false;
  void borrowVillagePlants(scene)
    ?.then((library) => {
      if (disposed) return;
      for (const [i, instances] of trees.entries()) {
        if (!instances.length) continue;
        const model = i ? 'Tree_Broadleaf_E_Far' : 'Tree_Broadleaf_C_Far';
        const parts = library.get(model) ?? library.get('Tree_Broadleaf_Far') ?? [];
        for (const part of parts) {
          const batch = new InstancedMesh(part.geometry, part.material, instances.length);
          batch.name = 'Park ' + model;
          batch.userData.impactKind = 'tree';
          batch.castShadow = batch.receiveShadow = true;
          instances.forEach((matrix, index) => batch.setMatrixAt(index, matrix));
          parent.add(batch);
          plantTrees(batch);
          batches.push(batch);
        }
      }
    })
    .catch(() => {
      /* Lawns remain available without optional vegetation. */
    });
  return () => {
    if (disposed) return;
    disposed = true;
    lawn.removeFromParent();
    geometry.dispose();
    lawn.material.dispose();
    for (const batch of batches) {
      batch.removeFromParent();
      batch.dispose();
    }
  };
}
