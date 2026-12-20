import { readFileSync } from 'node:fs';
import { Box3, Mesh, MeshStandardMaterial, Vector3 } from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

it('ships four independently placeable Desert Front exteriors with rotating hubs', async () => {
  const bytes = readFileSync('public/assets/models/desert-fleet.glb');
  expect(bytes.length).toBeLessThan(6_000_000);
  const { scene, animations } = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
  expect(animations).toHaveLength(0);
  expect(scene.children).toHaveLength(4);
  const finishes = new Set<number>();
  for (const [name, count] of Object.entries({ FPV: 4, Shahed: 1, Reaper: 1, Missile: 0 })) {
    const root = scene.children.find((child) => child.name === name);
    if (!root) throw new Error(name);
    expect(root.position.length()).toBe(0);
    const hubs = root.children.filter((child) => child.name.startsWith(name === 'FPV' ? 'Rotor' : 'Prop'));
    expect(hubs).toHaveLength(count);
    for (const hub of hubs) expect(hub.position.length()).toBeGreaterThan(0.1);
    let triangles = 0;
    root.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      const { material, geometry } = node;
      if (!(material instanceof MeshStandardMaterial)) throw new Error(node.name);
      expect(material.map).toBeNull();
      finishes.add(material.roughness);
      expect(geometry.hasAttribute('color')).toBe(true);
      triangles += geometry.index.count / 3;
    });
    expect(triangles, name).toBeGreaterThan(count ? 3000 : 700);
    const box = new Box3().setFromObject(root, true);
    const size = box.getSize(new Vector3());
    expect(box.containsPoint(new Vector3())).toBe(true);
    expect(root.scale.toArray()).toEqual([1, 1, 1]);
    if (name === 'FPV') {
      expect(box.min.y).toBeCloseTo(-0.055, 4);
      for (const rotor of hubs) {
        const distances = hubs.map((h) => h.position.distanceTo(rotor.position));
        expect(Math.max(...distances)).toBeCloseTo(0.225, 4);
        const bounds = new Box3().setFromObject(rotor, true).getSize(new Vector3());
        expect(Math.max(bounds.x, bounds.z)).toBeGreaterThan(0.102);
        expect(Math.max(bounds.x, bounds.z)).toBeLessThan(0.128);
      }
    } else if (name === 'Missile') {
      expect(size.z).toBeCloseTo(1);
    } else {
      expect(size.x).toBeCloseTo(name === 'Shahed' ? 2.5 : 20.1, 2);
      expect(size.z).toBeCloseTo(name === 'Shahed' ? 3.5 : 11, 2);
    }
    if (name === 'Reaper') {
      const gear = root.children.find((c) => c.name === 'GearReaper');
      if (!gear) throw new Error('missing retractable gear');
      expect(box.min.y).toBeCloseTo(-2.1, 4);
      const legs = [
        ['NoseLegReaper', 'NoseWheelReaper', new Vector3(0, -0.4, -3.06)],
        ['PortLegReaper', 'PortWheelReaper', new Vector3(-0.236, -0.364, 0.54)],
        ['StarboardLegReaper', 'StarboardWheelReaper', new Vector3(0.236, -0.364, 0.54)],
      ] as const;
      for (const [name, wheel, pivot] of legs) {
        const leg = gear.children.find((c) => c.name === name);
        if (!leg) throw new Error(name);
        expect(leg.position.distanceTo(pivot)).toBeLessThan(0.0001);
        expect(leg.scale.toArray()).toEqual([1, 1, 1]);
        expect(leg.quaternion.w).toBeCloseTo(1);
        const tyre = leg.children.find((c) => c.name === wheel)!;
        const bounds = new Box3().setFromObject(tyre, true);
        expect(bounds.min.y).toBeCloseTo(-2.1, 4);
        expect(bounds.getCenter(new Vector3()).distanceTo(tyre.getWorldPosition(new Vector3()))).toBeLessThan(
          0.0001,
        );
      }
    }
  }
  expect(finishes.size).toBeGreaterThanOrEqual(5);
});
