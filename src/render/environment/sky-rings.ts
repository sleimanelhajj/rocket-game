/** Optional flight hoops. See docs/specs/ring-view.md. */
import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  type Scene,
} from 'three/webgpu';
import type { SkyRoute } from '@/sim/sky-rings';

function hoopGeometry() {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const amber = new Color(0xff980d);
  const gold = new Color(0xffca28);
  const white = new Color(0xfff8ce);
  // Adjacent radial bands interpolate colour and alpha without a texture or bloom pass.
  const bands = [
    [0.88, amber, 0],
    [0.96, amber, 1],
    [0.99, gold, 1],
    [1.01, white, 1],
    [1.04, amber, 1],
    [1.12, amber, 0],
  ] as const;
  const segments = 96;
  for (let i = 0; i <= segments; i++) {
    const a = (i * Math.PI * 2) / segments;
    for (const [radius, color, alpha] of bands) {
      const n = positions.length / 3;
      positions.push(radius * Math.cos(a), radius * Math.sin(a), 0);
      colors.push(color.r, color.g, color.b, alpha);
      if (i && n % bands.length) {
        const prev = n - bands.length;
        indices.push(prev - 1, prev, n, prev - 1, n, n - 1);
      }
    }
  }
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    const cardinal = i % 3 === 0;
    const halfAngle = ((cardinal ? 3 : 1) * Math.PI) / 180;
    const n = positions.length / 3;
    for (const angle of [a - halfAngle, a + halfAngle]) {
      for (const r of [1.05, cardinal ? 1.16 : 1.12]) {
        positions.push(r * Math.cos(angle), r * Math.sin(angle), 0);
        colors.push(white.r, white.g, white.b, 1);
      }
    }
    indices.push(n, n + 1, n + 3, n, n + 3, n + 2);
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new Float32BufferAttribute(colors, 4));
  geo.setIndex(indices);
  return geo;
}

export function createRingView(scene: Scene) {
  const geometry = hoopGeometry();
  function batch(name: string, capacity: number, opacity: number) {
    const material = new MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity,
      depthWrite: false,
      fog: false,
      toneMapped: false,
      side: DoubleSide,
      forceSinglePass: true,
    });
    const mesh = new InstancedMesh(geometry, material, capacity);
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.visible = false;
    // Draw previews behind the leader, both before transparent flight effects.
    mesh.renderOrder = opacity === 1 ? -1 : -2;
    scene.add(mesh);
    return mesh;
  }
  const lead = batch('Sky ring', 1, 1);
  const preview = batch('Sky ring previews', 2, 0.5);
  const matrix = new Matrix4();
  let lastRoute: SkyRoute | undefined;
  let lastIndex = -1;
  return {
    update(route: SkyRoute | undefined, position: { x: number; y: number; z: number }) {
      if (!route) {
        lead.visible = preview.visible = false;
        lastRoute = undefined;
        return;
      }
      const { origin, dx, dz, rings } = route;
      const along = (position.x - origin.x) * dx + (position.z - origin.z) * dz;
      let first = 0;
      while (first < rings.length && rings[first]!.along <= along) first++;
      if (lastRoute === route && lastIndex === first) return;
      lastRoute = route;
      lastIndex = first;
      lead.visible = first < rings.length;
      preview.count = Math.min(2, Math.max(0, rings.length - first - 1));
      preview.visible = preview.count > 0;
      if (!lead.visible) return;
      for (let i = 0; i <= preview.count; i++) {
        const { x, y, z, radius } = rings[first + i]!;
        const u = dx * radius;
        const v = dz * radius;
        matrix.set(v, 0, u, x, 0, radius, 0, y, -u, 0, v, z, 0, 0, 0, 1);
        if (i === 0) lead.setMatrixAt(0, matrix);
        else preview.setMatrixAt(i - 1, matrix);
      }
      lead.instanceMatrix.needsUpdate = true;
      if (preview.visible) preview.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      for (const mesh of [lead, preview]) {
        mesh.removeFromParent();
        mesh.dispose();
        mesh.material.dispose();
      }
      geometry.dispose();
    },
  };
}
