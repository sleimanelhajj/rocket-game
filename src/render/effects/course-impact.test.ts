import {
  BoxGeometry,
  MeshBasicMaterial,
  InstancedMesh,
  Matrix4,
  Scene,
  Vector3,
  type Mesh,
  type PointLight,
  type SpriteNodeMaterial,
} from 'three/webgpu';
import { createRng } from '@/core';
import { courseBurstFor, EFFECTS_TIERS } from '@/config/effects';
import { DEFAULT_CAREER } from '@/config/career';
import { TARGETS } from '@/config/target-course';
import { createBillows, sampleBillows, secondaryPulse } from './impact-billows';
import { createRocketEffects } from './rocket-effects';

const point = new Vector3(17, 8, -52);
const eye = new Vector3(2, 8, 15);
const off = { engineOn: false, throttle: 0, nozzle: point, exhaustDir: eye, velocity: new Vector3() };
const sites = TARGETS.map((t) => ({ ...t, x: 20, y: 5, z: -56, range: 200 }));
const tank = sites.find((t) => t.model === 'Tank')!;

it('signals a nearby building only during the ground impact', () => {
  const scene = new Scene();
  const house = new InstancedMesh(new BoxGeometry(6, 6, 6), new MeshBasicMaterial(), 1);
  house.userData.impactKind = 'building';
  house.setMatrixAt(0, new Matrix4().setPosition(point));
  scene.add(house);
  const fx = createRocketEffects(scene, EFFECTS_TIERS.low);
  fx.crashed('water', point);
  expect(fx.buildingDamaged).toBe(false);
  fx.reset();
  fx.crashed('ground', point);
  expect(fx.buildingDamaged).toBe(true);
  fx.reset();
  expect(fx.buildingDamaged).toBe(false);
  fx.dispose();
});
it('discards transparent corners before they can write to the scene normal buffer', () => {
  const fx = createRocketEffects(new Scene(), EFFECTS_TIERS.high);
  const mesh = fx.root.getObjectByName('ground-impact') as Mesh;
  const material = mesh.material as SpriteNodeMaterial;
  expect(material.alphaTest).toBeGreaterThan(0);
  expect(material.alphaTest).toBeLessThanOrEqual(1 / 255);
  expect(material.depthWrite).toBe(false);
  fx.dispose();
});

it('opens a bright core before the rolling outer lobes and aligns moving sparks to the view', () => {
  const group = createBillows(createRng(31));
  const clouds = group.filter((b) => b.kind === 'cloud');
  sampleBillows(group, 0, eye);
  expect(clouds.some((b) => b.alpha > 0 && b.heat > 1)).toBe(true);
  expect(clouds.some((b) => b.alpha === 0)).toBe(true);
  sampleBillows(group, 0.23, eye);
  expect(clouds.every((b) => b.alpha > 0)).toBe(true);
  const spark = group.find((b) => b.kind === 'fleck' && b.heat > 0 && b.streak > 2)!;
  expect(spark).toBeDefined();
  const { x, y, z, rotation } = spark;
  sampleBillows(group, 0.23, new Vector3(8, 6, -3));
  expect(spark.rotation).not.toEqual(rotation);
  expect([spark.x, spark.y, spark.z]).toEqual([x, y, z]);
  sampleBillows(group, 0.23, new Vector3(0, 5, 0));
  expect(group.every((b) => Number.isFinite(b.rotation))).toBe(true);
});

it('distinguishes every model, uses vehicle contact and keeps the dust on the ground', () => {
  const styles = sites.map((t) => secondaryPulse(point, t));
  expect(new Set(styles.map((s) => s.style)).size).toBe(10);
  expect(styles.every((s) => s.style.delay >= 0.15 && s.style.delay <= 0.34)).toBe(true);
  for (const t of sites) {
    const pulse = secondaryPulse(point, t);
    if (t.road) expect([pulse.x, pulse.z]).toEqual([0, 0]);
    if (t.model === 'Tank') expect([pulse.x, pulse.z]).toEqual([3, -4]);
    const group = createBillows(createRng(9), pulse);
    sampleBillows(group, 0.1, eye);
    expect(group.filter((b) => b.secondary).every((b) => b.alpha === 0)).toBe(true);
    sampleBillows(group, pulse.style.delay + 0.08, eye);
    expect(group.some((b) => b.secondary && b.heat > 0 && b.alpha > 0)).toBe(true);
    const firstCloud = group.filter((b) => !b.secondary && b.kind === 'cloud');
    expect(firstCloud.every((b) => b.heat === 0)).toBe(true);
    expect(firstCloud.some((b) => b.alpha > 0.35)).toBe(true);
    for (const b of group.filter((b) => b.kind === 'dust')) {
      expect(point.y + b.y).toBeGreaterThan(t.y);
      expect(point.y + b.y).toBeLessThan(t.y + (pulse.style.masonry ? 7 : 2));
    }
    expect(group).toHaveLength(144);
    expect(group.filter((b) => !b.detail)).toHaveLength(96);
    sampleBillows(group, 1.625, eye);
    expect(group.every((b) => b.heat === 0)).toBe(true);
    if (t.model === 'Hangar' || t.model === 'Barracks') {
      expect(group.some((b) => b.crown && b.alpha > 0.35)).toBe(true);
    }
  }
});

it('covers the prop at the two flash peaks with broader bursts for buildings', () => {
  for (const t of sites) {
    const group = createBillows(createRng(31), secondaryPulse(point, t));
    const opening = t.model === 'Barracks' || t.model === 'Hangar' ? 6 : 4;
    for (const age of [0, 0.1, courseBurstFor(t.model).delay]) {
      sampleBillows(group, age, eye);
      const second = age > 0.1;
      expect(
        group.some(
          (b) =>
            b.kind === 'cloud' &&
            !!b.secondary === second &&
            b.alpha > 0.65 &&
            b.heat > 0.5 &&
            b.size >= opening,
        ),
      ).toBe(true);
    }
  }
});

it('shows two flash peaks in one draw, freezes both on pause and respects Low on tier changes', () => {
  const scene = new Scene();
  const fx = createRocketEffects(scene, EFFECTS_TIERS.high);
  const mesh = fx.root.getObjectByName('ground-impact') as Mesh;
  const light = fx.root.getObjectByProperty('isPointLight', true) as PointLight;
  const delay = secondaryPulse(point, tank).style.delay;
  fx.crashed('ground', point, tank);
  fx.update(off, 0, eye);
  expect(light.intensity).toBeGreaterThan(0);
  fx.update(off, delay - 0.01, eye);
  const between = light.intensity;
  const firstCount = mesh.count;
  fx.update(off, 0, eye);
  expect(light.intensity).toBe(between);
  fx.update(off, 0.05, eye);
  expect(light.intensity).toBeGreaterThan(between * 2);
  expect(light.position.x).toBe(tank.x);
  expect(mesh.count).toBeGreaterThan(firstCount);
  expect(mesh.count).toBeLessThanOrEqual(144);
  const count = mesh.count;
  const flash = light.intensity;
  fx.setTier(EFFECTS_TIERS.low);
  fx.update(off, 0, eye);
  expect(mesh.count).toBeLessThanOrEqual(96);
  expect(light.intensity).toBe(0);
  fx.setTier(EFFECTS_TIERS.high);
  fx.update(off, 0, eye);
  expect(mesh.count).toBe(count);
  expect(light.intensity).toBe(flash);
  expect(fx.root.children.filter((child) => child.name === 'ground-impact')).toHaveLength(1);
  fx.reset();
  fx.crashed('ground', point);
  fx.update(off, delay + 0.04, eye);
  expect(light.intensity).toBeLessThan(between);
  expect(mesh.count).toBeLessThanOrEqual(96);
  fx.reset();
  fx.update(off, 0.5, eye);
  expect(mesh.visible).toBe(false);
  expect(light.intensity).toBe(0);
  const dispose = vi.spyOn(mesh.geometry, 'dispose');
  fx.dispose();
  expect(dispose).toHaveBeenCalledOnce();
  expect(scene.children).toHaveLength(0);
});

it.each(['low', 'high'] as const)('signals one audible second burst on the same frame on %s', (tier) => {
  const fx = createRocketEffects(new Scene(), EFFECTS_TIERS[tier]);
  const delay = courseBurstFor('Tank').delay;
  fx.crashed('ground', point, tank);
  expect(fx.update(off, delay - 0.01, eye)).toBe(false);
  expect(fx.update(off, 0, eye)).toBe(false);
  expect(fx.update(off, 0.02, eye)).toBe(true);
  expect(fx.update(off, delay, eye)).toBe(false);
  fx.reset();
  fx.crashed('ground', point);
  expect(fx.update(off, delay + 0.1, eye)).toBe(false);
  fx.dispose();
});

it('enlarges the brown mark, flash and billows at maximum levels and restores original size on retry', () => {
  const fx = createRocketEffects(new Scene(), EFFECTS_TIERS.high);
  const mark = fx.root.getObjectByName('surface-scorch') as Mesh;
  const light = fx.root.getObjectByName('event-light') as PointLight;
  const score = (level: number) => {
    fx.reset();
    fx.crashed('ground', point, null, { ...DEFAULT_CAREER.levels, radius: level, warhead: level });
    fx.update(off, 0.1, eye);
    return [mark.scale.x, light.intensity, light.distance];
  };
  const start = score(0);
  expect(start[0]).toBe(1);
  score(40).forEach((value, i) => expect(value).toBeGreaterThan(start[i]!));
  expect(score(0)).toEqual(start);
  fx.dispose();
});
it('ignores course data for splash, bounds, and airborne effects', () => {
  const fx = createRocketEffects(new Scene(), EFFECTS_TIERS.low);
  for (const cause of ['water', 'outOfBounds', 'shockwave'] as const) {
    fx.crashed(cause, point, tank);
    fx.update(off, 0.5, eye);
    expect(fx.root.getObjectByName('ground-impact')?.visible).toBe(false);
    fx.reset();
  }
  fx.dispose();
});
