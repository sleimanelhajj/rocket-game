/** One lit draw over the moving glass triangles. See city-view.md. */
import { BufferGeometry, Mesh, MeshBasicMaterial } from 'three/webgpu';

const FLOORS = 42;
const FLOOR_HEIGHT = 4;
const FIRST_OFF = 0.15;
const LAST_OFF = 0.75;

export function isHeadquartersGlass(r: number, g: number, b: number) {
  return r < 0.2 && b > g + 0.025 && g > r + 0.025;
}

export function headquartersLights(fragments: Mesh) {
  const positions = fragments.geometry.getAttribute('position');
  const paint = fragments.geometry.getAttribute('color');
  if (!paint) return;
  const floors = Array.from({ length: FLOORS }, () => [] as number[]);
  // Breakup emits non-indexed triangles. Select both tones of blue curtain glass
  // before the debris animation shades them and changes their elevation.
  for (let i = 0; i < positions.count; i += 3) {
    if (!isHeadquartersGlass(paint.getX(i), paint.getY(i), paint.getZ(i))) continue;
    const y = (positions.getY(i) + positions.getY(i + 1) + positions.getY(i + 2)) / 3;
    floors[Math.floor(y / FLOOR_HEIGHT)]?.push(i, i + 1, i + 2);
  }
  const indices: number[] = [];
  const ends = [0];
  for (const floor of floors) {
    indices.push(...floor);
    ends.push(indices.length);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', positions);
  geometry.setIndex(indices);
  geometry.setDrawRange(0, indices.length);
  const material = new MeshBasicMaterial({
    color: 0xffeaab,
    fog: false,
    toneMapped: false,
    polygonOffset: true,
    polygonOffsetUnits: -1,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = 'Headquarters lights';
  mesh.frustumCulled = false;
  fragments.add(mesh);
  return {
    update(age: number) {
      const remaining = (LAST_OFF - age) / (LAST_OFF - FIRST_OFF);
      const lit = Math.max(0, Math.min(FLOORS, Math.ceil(remaining * (FLOORS - 1))));
      mesh.visible = lit > 0;
      geometry.setDrawRange(0, ends[lit]!);
    },
    dispose() {
      mesh.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
}
