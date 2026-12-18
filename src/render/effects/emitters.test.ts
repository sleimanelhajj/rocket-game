import { createRng } from '@/core';
import { EFFECTS_CONFIG as cfg } from '@/config/effects';
import { trailSpawnCount, blastParticles, explosionParticles, flameScale } from './emitters';

describe('trailSpawnCount', () => {
  it('spawns by distance at high speed', () => {
    const r = trailSpawnCount(0, 160, 1 / 60, cfg.trail); // 160 m in one frame
    expect(r.count).toBe(100);
  });

  it('uses the minimum rate when slow', () => {
    let carry = 0;
    let total = 0;
    for (let i = 0; i < 60; i++) {
      const r = trailSpawnCount(carry, 0, 1 / 60, cfg.trail);
      carry = r.carry;
      total += r.count;
    }
    expect(total).toBe(cfg.trail.minRatePerS);
  });

  it('total is independent of frame rate (carry keeps the fraction)', () => {
    const run = (fps: number) => {
      let carry = 0;
      let total = 0;
      const speed = 237;
      for (let i = 0; i < fps * 2; i++) {
        const r = trailSpawnCount(carry, speed / fps, 1 / fps, cfg.trail);
        carry = r.carry;
        total += r.count;
      }
      return total;
    };
    expect(Math.abs(run(30) - run(144))).toBeLessThanOrEqual(1);
    expect(run(60)).toBeCloseTo((237 * 2) / cfg.trail.spacingM, -1);
  });
});

describe('bursts', () => {
  const origin = { x: 10, y: 5, z: -3 };

  it('launch blast is deterministic and has smoke + fire', () => {
    const a = blastParticles(createRng(7), origin, cfg);
    const b = blastParticles(createRng(7), origin, cfg);
    expect(a).toEqual(b);
    expect(a.smoke).toHaveLength(cfg.blast.puffs);
    expect(a.fire).toHaveLength(cfg.blast.firePuffs);
    // ground-hugging: mostly horizontal velocity
    for (const p of a.smoke) expect(Math.abs(p.vy)).toBeLessThan(Math.hypot(p.vx, p.vz) + 3);
  });

  it('ground explosion has a fireball and rising smoke', () => {
    const e = explosionParticles(createRng(1), 'ground', origin, cfg);
    expect(e.fire).toHaveLength(cfg.explosion.firePuffs);
    expect(e.smoke).toHaveLength(cfg.explosion.smokePuffs);
    expect(e.flash).toBe(true);
    expect(e.smoke.every((p) => p.buoyancy > 0)).toBe(true);
  });

  it('water impact is a splash: no fire, no flash, spray goes up', () => {
    const e = explosionParticles(createRng(1), 'water', origin, cfg);
    expect(e.fire).toHaveLength(0);
    expect(e.flash).toBe(false);
    expect(e.smoke).toHaveLength(cfg.splash.puffs);
    expect(e.smoke.filter((p) => p.vy > 0).length).toBeGreaterThan(cfg.splash.puffs * 0.8);
  });

  it('out of bounds produces nothing', () => {
    const e = explosionParticles(createRng(1), 'outOfBounds', origin, cfg);
    expect(e.fire.length + e.smoke.length).toBe(0);
  });
});

describe('flameScale', () => {
  it('is zero when the engine is off', () => {
    expect(flameScale(1, false, cfg.flame)).toBe(0);
  });
  it('grows with throttle from the idle minimum to 1', () => {
    expect(flameScale(0, true, cfg.flame)).toBeCloseTo(cfg.flame.minThrottleScale);
    expect(flameScale(1, true, cfg.flame)).toBeCloseTo(1);
    expect(flameScale(0.5, true, cfg.flame)).toBeGreaterThan(flameScale(0.2, true, cfg.flame));
  });
});

it('keeps an aerial interception visible from the pulled-back camera without adding particles', () => {
  const at = { x: 0, y: 200, z: 3 };
  const burst = explosionParticles(createRng(2), 'intercept', at, cfg);
  expect(burst.fire).toHaveLength(cfg.explosion.firePuffs);
  expect(burst.fire[0]!.startSize).toBeGreaterThanOrEqual(8);
  expect(burst.smoke[0]!.endSize).toBeGreaterThanOrEqual(40);
  expect(burst.fire[0]!.y).toBe(at.y);
});
