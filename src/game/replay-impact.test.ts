import { BoxGeometry, InstancedMesh, Matrix4, MeshBasicMaterial, Scene, Vector3 } from 'three/webgpu';
import { DEFAULT_CAREER } from '@/config/career';
import { TARGETS } from '@/config/target-course';
import { EFFECTS_TIERS } from '@/config/effects';
import { createRocketEffects } from '@/render/effects/rocket-effects';
import { aftermathDuration, createReplayImpact } from './replay-impact';

const strike = {
  cause: 'ground' as const,
  position: new Vector3(8, 3, -4),
  velocity: new Vector3(20, -54, 0),
  levels: DEFAULT_CAREER.levels,
  hit: null,
  directHit: false,
  nuclear: false,
  wonFinale: false,
  ageS: 2,
};
const eye = new Vector3(8, 7, 20);

it('reports the secondary flash on its visual frame and clears it on rewind', () => {
  const fx = createRocketEffects(new Scene(), EFFECTS_TIERS.medium);
  const replay = createReplayImpact(fx, []);
  const hit = { ...TARGETS.find((t) => t.model === 'Tank')!, x: 8, y: 3, z: -4, range: 40 };
  const frame = (age: number | null) => {
    replay.update(age, { ...strike, hit }, 754, eye, vi.fn());
    return replay.propBurst;
  };
  expect(frame(0)).toBe(false);
  expect(frame(0.25)).toBe(false);
  expect(frame(0.31)).toBe(true);
  expect(frame(0.32)).toBe(false);
  expect(frame(0.31)).toBe(true);
  expect(frame(null)).toBe(false);
  fx.dispose();
});

it('holds the strike without inventing an explosion when the flight leaves the map', () => {
  const causes = ['ground', 'water', 'shockwave', 'shield', 'outOfBounds'] as const;
  expect(causes.map(aftermathDuration)).toEqual([6, 3, 3, 3, 0]);
});

it('rebuilds the blast and scattering masonry from the original buildings, even on a direct seek', () => {
  const scene = new Scene();
  const house = new InstancedMesh(new BoxGeometry(6, 6, 6), new MeshBasicMaterial(), 1);
  house.userData.impactKind = 'building';
  house.setMatrixAt(0, new Matrix4().setPosition(strike.position));
  scene.add(house);
  const fx = createRocketEffects(scene, EFFECTS_TIERS.medium, undefined, () => 0);
  const sites = { reset: vi.fn(), impact: vi.fn() };
  const replay = createReplayImpact(fx, [sites]);
  const draw = vi.fn((_dt: number, active: boolean) => {
    house.visible = true;
    return active;
  });
  const frame = (age: number | null) => replay.update(age, strike, 754, eye, draw);
  const plume = fx.root.getObjectByName('ground-impact')!;
  const masonry = () => scene.getObjectByName('impact-masonry') as InstancedMesh;
  house.visible = false;
  frame(0.35);
  expect(draw.mock.calls).toEqual([
    [0, false],
    [0.35, true],
  ]);
  expect(fx.impactSeed).toBe(754);
  expect(plume.visible).toBe(true);
  expect(fx.buildingDamaged).toBe(true);
  const initial = masonry().instanceMatrix.array.slice();
  frame(0.35);
  expect(masonry().instanceMatrix.array).toEqual(initial);
  expect(sites.impact).toHaveBeenCalledTimes(1);
  frame(2.6);
  expect(masonry().instanceMatrix.array).not.toEqual(initial);
  frame(0.35);
  expect(masonry().instanceMatrix.array).toEqual(initial);
  expect(scene.children.filter((o) => o.name === 'impact-masonry')).toHaveLength(1);
  frame(null);
  expect(plume.visible).toBe(false);
  expect(masonry()).toBeUndefined();
  expect(house.count).toBe(1);
  frame(0);
  expect(plume.visible).toBe(true);
  replay.reset();
  expect(fx.buildingDamaged).toBe(false);
  expect(masonry()).toBeUndefined();
  fx.dispose();
  house.geometry.dispose();
  house.material.dispose();
  house.dispose();
});

it.each(['shield', 'defence'] as const)(
  'replays a %s interception with a single contact cue and no ground collapse',
  (cause) => {
    const fx = createRocketEffects(new Scene(), EFFECTS_TIERS.medium);
    const sites = { reset: vi.fn(), impact: vi.fn() };
    const replay = createReplayImpact(fx, [sites]);
    const contact = { ...strike, cause };
    expect(replay.update(0.1, contact, 26, eye, vi.fn())).toBe(true);
    expect(replay.update(0.4, contact, 26, eye, vi.fn())).toBe(false);
    expect(replay.update(0.4, contact, 26, eye, vi.fn())).toBe(false);
    expect(fx.counts().smoke).toBeGreaterThan(0);
    expect(sites.impact).not.toHaveBeenCalled();
    replay.reset();
    expect(fx.counts().smoke).toBe(0);
    fx.dispose();
  },
);
