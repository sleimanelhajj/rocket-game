import { createParticlePool, spawnParticle, stepParticles, clearParticles, particleVisual, type ParticleSpec } from './particle-pool';

const spec = (over: Partial<ParticleSpec> = {}): ParticleSpec => ({
  x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
  lifeS: 1, startSize: 1, endSize: 3,
  r0: 1, g0: 1, b0: 1, r1: 0, g1: 0, b1: 0,
  alpha: 1, buoyancy: 0, drag: 0,
  ...over,
});
const ENV = { windX: 0, windY: 0, windZ: 0 };

describe('particle pool', () => {
  it('spawns, ages and expires particles', () => {
    const p = createParticlePool(4);
    spawnParticle(p, spec({ lifeS: 0.5 }));
    expect(p.alive).toBe(1);
    stepParticles(p, 0.3, ENV);
    expect(p.alive).toBe(1);
    stepParticles(p, 0.3, ENV);
    expect(p.alive).toBe(0);
  });

  it('moves particles by velocity, buoyancy and drag', () => {
    const p = createParticlePool(1);
    spawnParticle(p, spec({ vx: 10, buoyancy: 2, drag: 0, lifeS: 10 }));
    stepParticles(p, 0.5, ENV);
    expect(p.px[0]).toBeCloseTo(5, 5);
    expect(p.vy[0]).toBeCloseTo(1, 5);
    const q = createParticlePool(1);
    spawnParticle(q, spec({ vx: 10, drag: 2, lifeS: 10 }));
    stepParticles(q, 0.1, ENV);
    expect(q.vx[0]).toBeLessThan(10);
    expect(q.vx[0]).toBeGreaterThan(7);
  });

  it('drag pulls velocity toward the wind', () => {
    const p = createParticlePool(1);
    spawnParticle(p, spec({ drag: 5, lifeS: 100 }));
    for (let i = 0; i < 200; i++) stepParticles(p, 0.05, { windX: 2, windY: 0, windZ: 0 });
    expect(p.vx[0]).toBeCloseTo(2, 3);
  });

  it('overwrites the oldest particle when full', () => {
    const p = createParticlePool(2);
    spawnParticle(p, spec({ x: 1, lifeS: 10 }));
    stepParticles(p, 0.1, ENV);
    spawnParticle(p, spec({ x: 2, lifeS: 10 }));
    spawnParticle(p, spec({ x: 3, lifeS: 10 }));
    expect(p.alive).toBe(2);
    const xs = [p.px[0], p.px[1]].sort();
    expect(xs).toEqual([2, 3]);
  });

  it('shrinks a wrapped pool to its youngest particles and still overwrites the oldest first', () => {
    const p = createParticlePool(3);
    for (const x of [1, 2, 3]) spawnParticle(p, spec({ x }));
    stepParticles(p, 0.25, ENV);
    spawnParticle(p, spec({ x: 4 }));
    const smaller = createParticlePool(2, p);
    expect(smaller.alive).toBe(2);
    expect([...smaller.px]).toEqual([3, 4]);
    expect([...smaller.age]).toEqual([0.25, 0]);
    spawnParticle(smaller, spec({ x: 5 }));
    expect([...smaller.px]).toEqual([5, 4]);
  });

  it('grows without reviving expired particles or restarting motion and fades', () => {
    const p = createParticlePool(2);
    spawnParticle(p, spec({ lifeS: 0.1 }));
    spawnParticle(p, spec({ vx: 3, drag: 1, buoyancy: 2, alpha: 0.7 }));
    stepParticles(p, 0.25, ENV);
    const larger = createParticlePool(4, p);
    expect(larger.alive).toBe(1);
    expect(larger.cursor).toBe(1);
    stepParticles(larger, 0.25, ENV);
    stepParticles(p, 0.25, ENV);
    expect(larger.px[0]).toBe(p.px[1]);
    expect(larger.py[0]).toBe(p.py[1]);
    expect(particleVisual(larger, 0)).toEqual(particleVisual(p, 1));
  });

  it('clear removes everything', () => {
    const p = createParticlePool(3);
    spawnParticle(p, spec());
    spawnParticle(p, spec());
    clearParticles(p);
    expect(p.alive).toBe(0);
  });

  it('visual: size grows, colour moves to end colour, alpha fades in then out', () => {
    const p = createParticlePool(1);
    spawnParticle(p, spec({ lifeS: 1, startSize: 1, endSize: 3 }));
    const start = particleVisual(p, 0);
    stepParticles(p, 0.5, ENV);
    const mid = particleVisual(p, 0);
    stepParticles(p, 0.49, ENV);
    const end = particleVisual(p, 0);
    expect(start.size).toBeCloseTo(1, 5);
    expect(mid.size).toBeGreaterThan(1.5);
    expect(mid.size).toBeLessThan(3);
    expect(mid.r).toBeLessThan(1);
    expect(mid.alpha).toBeGreaterThan(end.alpha);
    expect(end.alpha).toBeLessThan(0.1);
    expect(start.alpha).toBeLessThan(mid.alpha + 1e-9);
  });
});
