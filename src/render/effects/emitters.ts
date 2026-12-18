/**
 * Pure emitters: how many trail puffs to spawn, and the particle bursts for launch and impact.
 * Spec: docs/specs/rocket-effects.md §2.1, §2.4–2.6
 */
import type { Rng } from '@/core';
import type { EffectsConfig } from '@/config/effects';
import type { CrashCause } from '@/sim/missile/types';
import type { ParticleSpec } from './particle-pool';

export interface Point3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface Burst {
  readonly fire: ParticleSpec[];
  readonly smoke: ParticleSpec[];
  /** Whether to flash the light. */
  readonly flash: boolean;
}

const EPS = 1e-9;
const GRAVITY = 9.81;

/** Distance-based spawning with a time-based floor; `carry` keeps the fractional remainder between frames. */
export function trailSpawnCount(
  carry: number,
  distanceM: number,
  dtS: number,
  t: EffectsConfig['trail'],
): { count: number; carry: number } {
  const want = carry + Math.max(distanceM / t.spacingM, dtS * t.minRatePerS);
  const count = Math.floor(want + EPS);
  return { count, carry: Math.max(0, want - count) };
}

/** Flame size factor: 0 when off, idle minimum → 1 with throttle. */
export function flameScale(throttle: number, engineOn: boolean, f: EffectsConfig['flame']): number {
  if (!engineOn) return 0;
  const th = Math.min(1, Math.max(0, throttle));
  return f.minThrottleScale + (1 - f.minThrottleScale) * th;
}

type Rgb = readonly [number, number, number];
function puff(
  o: Point3,
  v: Point3,
  lifeS: number,
  size: readonly [number, number],
  c0: Rgb,
  c1: Rgb,
  alpha: number,
  buoyancy: number,
  drag: number,
): ParticleSpec {
  return {
    x: o.x,
    y: o.y,
    z: o.z,
    vx: v.x,
    vy: v.y,
    vz: v.z,
    lifeS,
    startSize: size[0],
    endSize: size[1],
    r0: c0[0],
    g0: c0[1],
    b0: c0[2],
    r1: c1[0],
    g1: c1[1],
    b1: c1[2],
    alpha,
    buoyancy,
    drag,
  };
}

/** Random unit direction with y ≥ minY (upper hemisphere bias). */
function dir(rng: Rng, minY: number): Point3 {
  const y = rng.range(minY, 1);
  const a = rng.range(0, Math.PI * 2);
  const h = Math.sqrt(Math.max(0, 1 - y * y));
  return { x: Math.cos(a) * h, y, z: Math.sin(a) * h };
}
const scale = (d: Point3, s: number): Point3 => ({ x: d.x * s, y: d.y * s, z: d.z * s });

const DUST0: Rgb = [0.49, 0.41, 0.31];
const DUST1: Rgb = [0.57, 0.57, 0.56];
const FIRE0: Rgb = [1, 0.85, 0.5];
const FIRE1: Rgb = [0.9, 0.25, 0.05];
const SMOKE0: Rgb = [0.12, 0.11, 0.1];
const SMOKE1: Rgb = [0.32, 0.31, 0.3];
const SPRAY0: Rgb = [0.95, 0.97, 1];
const SPRAY1: Rgb = [0.8, 0.85, 0.9];

/** Launch: ground-hugging dust ring + short fire flash at the launcher. */
export function blastParticles(rng: Rng, o: Point3, cfg: EffectsConfig): Burst {
  const b = cfg.blast;
  const smoke: ParticleSpec[] = [];
  for (let i = 0; i < b.puffs; i++) {
    const a = ((i + rng.next()) * 2 * Math.PI) / b.puffs;
    const high = i % 4 === 0;
    const s = b.speedMps * (high ? rng.range(0.2, 0.5) : rng.range(0.55, 1));
    const v = { x: Math.cos(a) * s, y: high ? rng.range(2, 4) : rng.range(0.3, 1.4), z: Math.sin(a) * s };
    const origin = { x: o.x + v.x * 0.05, y: o.y + 0.38, z: o.z + v.z * 0.05 };
    smoke.push({
      ...puff(
        origin,
        v,
        b.lifeS * rng.range(0.7, 1.3),
        b.sizeM,
        high ? DUST1 : DUST0,
        DUST1,
        rng.range(0.26, 0.48),
        0.4,
        1.4,
      ),
      floorY: o.y + 0.15,
      fadeInS: rng.range(0.1, 0.24),
    });
  }
  const fire: ParticleSpec[] = [];
  for (let i = 0; i < b.firePuffs; i++) {
    const v = scale(dir(rng, 0), b.speedMps * rng.range(0.2, 0.6));
    const origin = { x: o.x, y: o.y + 0.65, z: o.z };
    fire.push(puff(origin, v, b.fireLifeS * rng.range(0.6, 1.2), [0.45, 1.6], FIRE0, FIRE1, 0.46, 0, 3));
  }
  return { fire, smoke, flash: true };
}

/** One seeded radial sector per puff keeps gaps even around the pad. */
export function padDust(rng: Rng, o: Point3, count: number, d: EffectsConfig['dust']): ParticleSpec[] {
  return Array.from({ length: count }, (_, i) => {
    const angle = ((i + rng.range(-d.jitter, d.jitter)) * 2 * Math.PI) / count;
    const dx = Math.cos(angle);
    const dz = Math.sin(angle);
    const r = rng.range(...d.radiusM);
    const speed = rng.range(...d.radialMps);
    const origin = { x: o.x + r * dx, y: o.y + d.liftM, z: o.z + r * dz };
    const velocity = { x: speed * dx, y: rng.range(...d.upMps), z: speed * dz };
    return {
      ...puff(
        origin,
        velocity,
        rng.range(...d.lifeS),
        d.diameterM,
        d.startColor,
        d.endColor,
        d.opacity,
        0,
        d.dragPerS,
      ),
      floorY: o.y + 0.15,
    };
  });
}

/** Impact: fireball + rising smoke on ground, spray on water, nothing when out of bounds. */
export function explosionParticles(
  rng: Rng,
  cause: CrashCause | 'intercept',
  o: Point3,
  cfg: EffectsConfig,
): Burst {
  if (cause === 'outOfBounds') return { fire: [], smoke: [], flash: false };
  if (cause === 'water') {
    const s = cfg.splash;
    const smoke: ParticleSpec[] = [];
    for (let i = 0; i < s.puffs; i++) {
      const d = dir(rng, 0.75);
      const v = scale(d, s.speedMps * rng.range(0.3, 1));
      smoke.push(
        puff(o, v, s.lifeS * rng.range(0.6, 1.2), s.sizeM, SPRAY0, SPRAY1, 0.75, -GRAVITY * 0.6, 0.8),
      );
    }
    return { fire: [], smoke, flash: false };
  }
  const aerial = cause === 'intercept';
  const e = cfg.explosion;
  const flame = aerial ? ([8, 32] as const) : e.fireSizeM;
  const cloud = aerial ? ([9, 48] as const) : e.smokeSizeM;
  const fire: ParticleSpec[] = [];
  for (let i = 0; i < e.firePuffs; i++) {
    const v = scale(dir(rng, aerial ? -1 : -0.1), (aerial ? 3 : 1) * e.fireSpeedMps * rng.range(0.25, 1));
    fire.push(puff(o, v, e.fireLifeS * rng.range(0.6, 1.3), flame, FIRE0, FIRE1, 1, 2, 3.5));
  }
  const smoke: ParticleSpec[] = [];
  for (let i = 0; i < e.smokePuffs; i++) {
    const v = scale(dir(rng, aerial ? -1 : 0.1), (aerial ? 3 : 1) * e.smokeSpeedMps * rng.range(0.3, 1));
    smoke.push(
      puff(
        o,
        v,
        e.smokeLifeS * rng.range(0.6, 1.3),
        cloud,
        SMOKE0,
        SMOKE1,
        0.8,
        e.smokeBuoyancyMps2 * rng.range(0.6, 1.2),
        1,
      ),
    );
  }
  return { fire, smoke, flash: true };
}
