import { Box3, Mesh, Vector3 } from 'three/webgpu';
import { readArtwork } from './asset-fixture';

const specs = [
  ['Kizilelma', 14.5, 10, 1.85],
  ['X47B', 11.63, 18.93, 2],
  ['Okhotnik', 14, 20, 2.3],
] as const;

it('ships three metric jet exteriors with independently retractable tricycle gear', async () => {
  const { scene } = await readArtwork('assets/models/desert-stealth.glb');
  expect(scene.children.map((obj) => obj.name).sort()).toEqual(['Kizilelma', 'Okhotnik', 'X47B']);
  for (const [name, length, span, height] of specs) {
    const craft = scene.getObjectByName(name) as Mesh;
    const bounds = new Box3().setFromObject(craft);
    const size = bounds.getSize(new Vector3());
    expect(size.x).toBeCloseTo(span, 4);
    expect(size.z).toBeCloseTo(length, 4);
    expect(bounds.min.z).toBeCloseTo(-length / 2, 4);
    expect(bounds.min.y).toBeCloseTo(-height, 4);
    const gear = craft.getObjectByName('Gear' + name)!;
    expect(gear.parent).toBe(craft);
    expect(gear.children).toHaveLength(3);
    const pos = craft.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      if (pos.getZ(i) < bounds.min.z + 0.05) expect(Math.abs(pos.getX(i))).toBeLessThan(0.2);
      if (Math.abs(pos.getX(i)) > span * 0.49) expect(pos.getZ(i)).toBeGreaterThan(0);
    }
    for (const [prefix, side] of [
      ['Nose', 0],
      ['Port', -1],
      ['Starboard', 1],
    ] as const) {
      const leg = gear.getObjectByName(prefix + 'Leg' + name) as Mesh;
      const wheel = gear.getObjectByName(prefix + 'Wheel' + name) as Mesh;
      expect(leg.parent).toBe(gear);
      expect(wheel.parent).toBe(leg);
      for (const part of [craft, leg, wheel]) {
        expect(part).toBeInstanceOf(Mesh);
        expect(part.geometry.getAttribute('color').count).toBe(part.geometry.getAttribute('position').count);
        expect(part.scale.toArray()).toEqual([1, 1, 1]);
        expect(part.quaternion.w).toBeCloseTo(1);
      }
      expect(Math.abs(leg.position.y)).toBeLessThan(0.4);
      const tire = new Box3().setFromObject(wheel);
      const axle = wheel.getWorldPosition(new Vector3());
      expect(tire.min.y).toBeCloseTo(-height, 4);
      expect(tire.getCenter(new Vector3()).distanceTo(axle)).toBeLessThan(0.001);
      expect(Math.sign(axle.x)).toBe(side);
      expect(axle.z < -1).toBe(side === 0);
      wheel.rotation.x = Math.PI / 2;
      if (side) leg.rotation.z = (-side * Math.PI) / 3;
      else leg.rotation.x = -Math.PI / 3;
      const folded = wheel.getWorldPosition(new Vector3());
      expect(folded.y).toBeGreaterThan(axle.y + 0.3);
      if (side) expect(Math.abs(folded.x)).toBeLessThan(Math.abs(axle.x));
      else expect(folded.z).toBeGreaterThan(axle.z);
      if (side) {
        const radius = tire.getSize(new Vector3()).y / 2;
        leg.rotation.z = (-side * Math.PI) / 2;
        expect(side * wheel.getWorldPosition(new Vector3()).x).toBeGreaterThan(radius);
      }
    }
  }
});
