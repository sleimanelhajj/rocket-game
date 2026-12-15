import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshStandardMaterial,
} from 'three/webgpu';
import { CHUTE_S, DROGUE_S, FLIGHT_SECONDS } from '@/civil/profile';
import { MathUtils } from 'three/webgpu';

// Sewn, scalloped gores with suspension lines. Geometry stays shared across all three canopies.
function canopy() {
  const points: number[] = [],
    colors: number[] = [],
    indices: number[] = [],
    lines: number[] = [];
  const red = new Color(0xdb3321),
    white = new Color(0xfff8e9);
  const gores = 32,
    rows = 12,
    columns = 5;
  for (let panel = 0; panel < gores; panel++) {
    for (let i = 0; i <= rows; i++) {
      const t = i / rows;
      for (let j = 0; j <= columns; j++) {
        const u = j / columns,
          a = ((panel + u) * Math.PI * 2) / gores;
        const bulge = Math.sin(Math.PI * u) * 0.026;
        const r = Math.sin(0.1 + t * 1.44) * (1 + bulge);
        const x = Math.cos(a) * r,
          z = Math.sin(a) * r;
        const y = Math.cos(t * 1.51) * 0.7 + bulge;
        const v = points.length / 3;
        points.push(x, y, z);
        const cloth = panel % 8 < 4 ? red : white;
        colors.push(cloth.r, cloth.g, cloth.b);
        if (j && i) indices.push(v - columns - 2, v - 1, v, v - columns - 2, v, v - columns - 1);
        if (i === rows && j === 0) lines.push(x, y, z, x * 0.045, -2.25, z * 0.045);
      }
    }
  }
  const shell = new BufferGeometry();
  shell.setAttribute('position', new Float32BufferAttribute(points, 3));
  shell.setAttribute('color', new Float32BufferAttribute(colors, 3));
  shell.setIndex(indices);
  shell.computeVertexNormals();
  const threads = new BufferGeometry();
  threads.setAttribute('position', new Float32BufferAttribute(lines, 3));
  const pack = new Group();
  pack.add(new Mesh(shell, new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, roughness: 1 })));
  pack.add(
    new LineSegments(threads, new LineBasicMaterial({ color: 0xe1d5ba, transparent: true, opacity: 0.59 })),
  );
  return pack;
}
export function recovery() {
  const root = new Group(),
    fabric = canopy();
  const units = Array.from({ length: 3 }, (_, i) => {
    const tether = new Group(),
      cloth = fabric.clone();
    tether.rotation.y = (i * Math.PI * 2) / 3 + 0.2;
    tether.add(cloth);
    root.add(tether);
    return cloth;
  });
  function update(t: number) {
    const main = MathUtils.smoothstep(t, CHUTE_S, CHUTE_S + 7);
    const opening = MathUtils.smoothstep(t, DROGUE_S, DROGUE_S + 3);
    root.visible = opening > 0;
    const scale = opening * (1.62 + main * 5.3);
    units.forEach((unit, i) => {
      const tilt = -0.573 + Math.sin(i * 2.1 + t * 0.46) * 0.026;
      unit.rotation.z = tilt;
      unit.scale.setScalar(scale);
      unit.position.set(-Math.sin(tilt) * scale * 2.25, Math.cos(tilt) * scale * 2.25, 0);
    });
    root.rotation.y = Math.sin(t * 0.047) * 0.1 - 0.5;
    root.rotation.z = Math.sin(t * 0.21) * 0.024 * MathUtils.smoothstep(FLIGHT_SECONDS - t, 0, 6);
    return scale;
  }
  return { root, update };
}
