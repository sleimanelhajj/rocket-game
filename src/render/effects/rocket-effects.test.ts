import { DEFAULT_CAREER } from '@/config/career';
import { Scene, Vector3 } from 'three/webgpu';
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
