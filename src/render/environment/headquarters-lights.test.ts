import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Group, Mesh, Scene, Vector3 } from 'three/webgpu';
import { COURSE_PAD_Z, TARGETS, type CourseTarget } from '@/config/target-course';
import { citySites } from '@/config/city-sites';
import { DEFAULT_CAREER } from '@/config/career';
import { EFFECTS_TIERS } from '@/config/effects';
import { createReplayImpact } from '@/game/replay-impact';
import { createRocketEffects } from '@/render/effects/rocket-effects';
import { buildingKey } from '@/sim/world/building-damage';
import { createCityView } from './city-view';

const targets = TARGETS.filter((t) => t.briefing === 'CityHQ');

it.each(targets)('blacks out $name from the crown down only on a direct clear', async (spec) => {
  const { scene: kit } = await new GLTFLoader().parseAsync(
    Uint8Array.from(readFileSync('public/assets/models/city.glb')).buffer,
    '',
  );
  const scene = new Scene();
  const target: CourseTarget = {
    ...spec,
    x: spec.east,
    y: 0,
    z: COURSE_PAD_Z - spec.north,
    range: spec.north,
  };
  const sites = citySites({
    source: 'authored',
    targets: [target],
    groundHeightAt: () => 0,
    seaLevel: -1,
    halfExtent: 21000,
  });
  const site = sites.find((s) =>
    s.objects.some((o) => o.x === target.x && o.z === target.z && o.model === 'Pinnacle'),
  )!;
  expect(site).toBeDefined();
  const city = createCityView(scene, [site], async () => kit as Group, [target]);
  const fx = createRocketEffects(scene, EFFECTS_TIERS.medium, undefined, () => 0);
  const impact = createReplayImpact(fx, [city]);
  onTestFinished(() => {
    impact.reset();
    fx.dispose();
    city.dispose();
  });
  const at = new Vector3(target.x, 100, target.z + 14);
  const strike = {
    cause: 'ground' as const,
    hit: target,
    directHit: true,
    position: at,
    velocity: new Vector3(0, 0, -20),
    ageS: 1,
    levels: DEFAULT_CAREER.levels,
    nuclear: false,
    wonFinale: false,
  };
  const eye = at.clone().add(new Vector3(0, 0, 180));
  const lamps = () => scene.getObjectByName('Headquarters lights') as Mesh;
  city.update(true, at, 1, 0);
  await Promise.resolve();
  city.update(true, at, 1, 0);
  impact.live({ ...strike, directHit: false });
  expect(lamps()).toBeUndefined();
  impact.reset();
  const seed = impact.live(strike);
  const light = lamps();
  expect(light).toBeDefined();
  expect(light.material).toMatchObject({ isMeshBasicMaterial: true, fog: false, depthTest: true });
  const glass = light.geometry;
  const positions = glass.getAttribute('position');
  const facade = (light.parent as Mesh).geometry;
  const paint = facade.getAttribute('color');
  const upper = glass.index!.getX(glass.drawRange.count - 1);
  const original = paint.getZ(upper);
  const top = () => {
    let height = 0;
    for (let i = 0; i < glass.drawRange.count; i++)
      height = Math.max(height, positions.getY(glass.index!.getX(i)));
    return height;
  };
  expect(top()).toBeCloseTo(168);
  const full = glass.drawRange.count;
  const release = vi.spyOn(glass, 'dispose');
  const off = {
    engineOn: false,
    throttle: 0,
    nozzle: at,
    exhaustDir: new Vector3(),
    velocity: strike.velocity,
  };
  fx.update(off, 0.45, eye);
  expect(paint.getZ(upper)).toBeLessThan(original * 0.31);
  expect(top()).toBeGreaterThan(76);
  expect(top()).toBeLessThan(92);
  const midway = glass.drawRange.count;
  expect(midway).toBeLessThan(full);
  fx.update(off, 0.31, eye);
  expect(light.visible).toBe(false);
  fx.update(off, 2.3, eye);
  expect(scene.getObjectByName('impact-masonry')).toBeDefined();
  facade.computeBoundingBox();
  expect(facade.boundingBox!.max.y).toBeLessThan(12);
  impact.reset();
  expect(release).toHaveBeenCalledOnce();
  expect(lamps()).toBeUndefined();
  const seek = (age: number) => impact.update(age, strike, seed, eye, (dt) => city.update(true, at, 1, dt));
  seek(1);
  expect(lamps().visible).toBe(false);
  seek(0.45);
  expect(lamps().geometry.drawRange.count).toBe(midway);
  impact.reset();
  const key = buildingKey(target.x, target.z);
  const damage = { x: target.x, y: 168, z: target.z, power: 1, radius: 10 };
  for (const full of [false, true]) {
    city.update(true, at, 1, 0, [], new Map([[key, { ...damage, full }]]));
    impact.live(strike);
    expect(!!lamps()).toBe(!full);
    impact.reset();
  }
});
