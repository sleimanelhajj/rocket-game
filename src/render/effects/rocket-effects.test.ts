import { DEFAULT_CAREER } from '@/config/career';
import { type InstancedMesh, type Mesh, Scene, Vector3 } from 'three/webgpu';
import { EFFECTS_CONFIG, EFFECTS_TIERS } from '@/config/effects';
import { createRocketEffects, type RocketEffectsState } from './rocket-effects';

const burning = (z: number): RocketEffectsState => ({
  engineOn: true,
  throttle: 1,
  nozzle: new Vector3(0, 50, z),
  exhaustDir: new Vector3(0, 0, -1),
  velocity: new Vector3(0, 0, 200),
});

describe('rocket effects', () => {
  it('recreates the incoming fragment sweep on reset, pause and a one-second seek', () => {
    const fx = createRocketEffects(new Scene(), EFFECTS_TIERS.ultra);
    const off = { ...burning(300), engineOn: false };
    const velocity = new Vector3(-150, -30, 75);
    const debris = fx.root.getObjectByName('impact-fragments') as InstancedMesh;
    const sample = (dt: number) => {
      fx.update(off, dt);
      expect(debris.count).toBeGreaterThan(0);
      return debris.instanceMatrix.array.slice(0, debris.count * 16);
    };
    fx.update(off, 0.01);
    fx.crashed('ground', off.nozzle, null, undefined, false, { velocity });
    const seed = fx.impactSeed;
    const start = sample(0);
    const early = sample(1 / 128);
    expect(early).not.toEqual(start);
    expect(sample(0)).toEqual(early);
    const late = sample(127 / 128);
    fx.reset();
    fx.crashed('ground', off.nozzle, null, undefined, false, { velocity, seed });
    expect(sample(0)).toEqual(start);
    expect(sample(1)).toEqual(late);
    expect(velocity.length()).toBeGreaterThan(100);
    fx.reset();
    fx.crashed('ground', off.nozzle, null, undefined, false, { velocity: velocity.negate(), seed });
    expect(sample(1)).not.toEqual(late);
    fx.dispose();
  });

  it('extends the debris spray and restores each live budget after a replay', () => {
    const fx = createRocketEffects(new Scene(), EFFECTS_TIERS.medium);
    const off = { ...burning(100), engineOn: false };
    const debris = fx.root.getObjectByName('impact-fragments') as InstancedMesh;
    function burst(seed?: number) {
      fx.reset();
      fx.crashed('ground', off.nozzle, null, undefined, false, { velocity: off.velocity, seed });
      fx.update(off, 0.25);
      return debris.count;
    }
    const live = burst();
    const seed = fx.impactSeed;
    const original = debris.instanceMatrix.array.slice(0, live * 16);
    expect(burst(seed)).toBeGreaterThan(live);
    expect(debris.instanceMatrix.array.slice(0, live * 16)).toEqual(original);
    fx.setTier(EFFECTS_TIERS.low);
    expect(burst()).toBe(0);
    expect(burst(seed)).toBeGreaterThan(0);
    expect(burst(seed)).toBeLessThanOrEqual(80);
    fx.setTier(EFFECTS_TIERS.medium);
    expect(burst()).toBe(live);
    fx.dispose();
  });

  it('shows the next smoke detail during replay and keeps the live budget after reset', () => {
    const fx = createRocketEffects(new Scene(), EFFECTS_TIERS.low);
    const off = { ...burning(100), engineOn: false };
    const layer = fx.root.getObjectByName('ground-impact') as Mesh;
    function count(seed?: number) {
      fx.reset();
      fx.crashed('ground', off.nozzle, null, undefined, false, { velocity: off.velocity, seed });
      fx.update(off, 0.3);
      return layer.count;
    }
    const live = count();
    expect(count(fx.impactSeed)).toBeGreaterThan(live);
    expect(count()).toBe(live);
    fx.dispose();
  });

  it('repeats the seeded aerial plume without consuming another live impact seed', () => {
    const fx = createRocketEffects(new Scene(), EFFECTS_TIERS.high);
    const off = { ...burning(100), engineOn: false };
    const smoke = fx.root.getObjectByName('particles_smoke') as Mesh;
    function burst(seed?: number) {
      fx.reset();
      fx.crashed('intercept', off.nozzle, null, undefined, false, { velocity: off.velocity, seed });
      fx.update(off, 0.2);
      expect(smoke.count).toBeGreaterThan(0);
      return smoke.geometry.getAttribute('puffBounds').array.slice(0, smoke.count * 4);
    }
    const first = burst();
    const seed = fx.impactSeed;
    expect(Number.isInteger(seed)).toBe(true);
    expect(burst(seed)).toEqual(first);
    expect(burst(seed)).toEqual(first);
    expect(burst()).not.toEqual(first);
    expect(fx.impactSeed).toBe(seed + 1);
    fx.dispose();
  });

  it('leaves a continuous trail while the engine burns, none when off', () => {
    const fx = createRocketEffects(new Scene(), EFFECTS_TIERS.high);
    for (let i = 0; i < 30; i++) fx.update(burning(i * (200 / 60)), 1 / 60);
    const expected = (29 * 200) / 60 / EFFECTS_CONFIG.trail.spacingM;
    expect(fx.counts().smoke).toBeGreaterThan(expected * 0.9);
    const before = fx.counts().smoke;
    fx.update({ ...burning(200), engineOn: false }, 1 / 60);
    expect(fx.counts().smoke).toBeLessThanOrEqual(before);
    fx.dispose();
  });

  it('expands and fades a separate pressure front only on large ground hits', () => {
    const fx = createRocketEffects(new Scene(), EFFECTS_TIERS.low);
    const front = fx.root.getObjectByName('ground-shockwave')!;
    const s = { ...burning(0), engineOn: false };
    const hit = (cause: 'ground' | 'water' | 'outOfBounds' | 'shockwave', warhead: number) => {
      fx.reset();
      fx.crashed(cause, s.nozzle, null, { ...DEFAULT_CAREER.levels, warhead });
      fx.update(s, 0.1);
    };
    for (const cause of ['water', 'outOfBounds', 'shockwave'] as const) {
      hit(cause, 40);
      expect(front.visible).toBe(false);
    }
    hit('ground', 15);
    expect(front.visible).toBe(false);
    hit('ground', 16);
    expect(front.visible).toBe(true);
    const initial = front.scale.x;
    fx.update(s, 0);
    expect(front.scale.x).toBe(initial);
    fx.update(s, 0.3);
    expect(front.scale.x).toBeGreaterThan(initial);
    fx.update(s, 0.5);
    expect(front.visible).toBe(true);
    expect(front.scale.x).toBeGreaterThan(7 * initial);
    hit('ground', 40);
    expect(front.scale.x).toBeGreaterThan(initial);
    fx.reset();
    expect(front.visible).toBe(false);
    fx.dispose();
  });

  it('launch blast, ground explosion and reset', () => {
    const fx = createRocketEffects(new Scene(), EFFECTS_TIERS.medium);
    fx.launched({ x: 0, y: 8, z: 0 });
    fx.update({ ...burning(0), engineOn: false }, 1 / 60);
    expect(fx.counts().smoke).toBeGreaterThan(0);
    fx.crashed('ground', { x: 0, y: 20, z: 300 });
    fx.update({ ...burning(0), engineOn: false }, 1 / 60);
    expect(fx.root.getObjectByName('ground-impact')?.visible).toBe(true);
    fx.reset();
    expect(fx.counts()).toEqual({ smoke: 0, fire: 0 });
    fx.dispose();
  });

  it('keeps the midair particles when only bloom changes', () => {
    const fx = createRocketEffects(new Scene(), EFFECTS_TIERS.high);
    fx.crashed('shockwave', new Vector3());
    fx.update({ ...burning(0), engineOn: false }, 0.12);
    const fire = fx.root.getObjectByName('particles_fire');
    fx.setTier({ ...EFFECTS_TIERS.high, bloom: false });
    expect(fx.root.getObjectByName('particles_fire') === fire).toBe(true);
    fx.dispose();
  });

  it('keeps the midair burst visible immediately when switching tiers while paused', () => {
    const fx = createRocketEffects(new Scene(), EFFECTS_TIERS.high);
    const off = { ...burning(0), engineOn: false };
    fx.crashed('shockwave', new Vector3());
    fx.update(off, 0.12);
    const before = fx.counts();
    expect(before.fire).toBeGreaterThan(0);
    expect(before.smoke).toBeGreaterThan(0);
    for (const tier of [EFFECTS_TIERS.low, EFFECTS_TIERS.ultra]) {
      fx.setTier(tier);
      expect(fx.counts()).toEqual(before);
      expect(fx.root.getObjectByName('particles_fire')).toMatchObject({ visible: true, count: before.fire });
      expect(fx.root.getObjectByName('particles_smoke')).toMatchObject({
        visible: true,
        count: before.smoke,
      });
      fx.update(off, 0);
      expect(fx.counts()).toEqual(before);
    }
    fx.dispose();
  });

  it('never exceeds the tier budget', () => {
    const fx = createRocketEffects(new Scene(), EFFECTS_TIERS.low);
    for (let i = 0; i < 300; i++) fx.update(burning(i * 10), 1 / 60);
    const c = fx.counts();
    expect(c.smoke + c.fire).toBeLessThanOrEqual(EFFECTS_TIERS.low.particleBudget);
    fx.dispose();
  });
});

describe('rocket effects: propulsion modes', () => {
  it('cruise trail is much fainter than the booster trail and has no nozzle fire', () => {
    const run = (propulsion: 'booster' | 'cruise') => {
      const fx = createRocketEffects(new Scene(), EFFECTS_TIERS.high);
      for (let i = 0; i < 30; i++) fx.update({ ...burning(i * 4), propulsion }, 1 / 60);
      const c = fx.counts();
      fx.dispose();
      return c;
    };
    expect(run('booster').fire).toBeGreaterThan(0);
    expect(run('cruise').fire).toBe(0);
    expect(run('cruise').smoke).toBeGreaterThan(0);
  });
});
