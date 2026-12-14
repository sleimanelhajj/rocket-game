/**
 * Fixed-capacity CPU particle pool (struct of arrays, no per-frame allocation). Pure: no Three.js.
 * Spec: docs/specs/rocket-effects.md §2.7
 */

export interface ParticleSpec {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly vx: number;
  readonly vy: number;
  readonly vz: number;
  readonly lifeS: number;
  readonly startSize: number;
  readonly endSize: number;
  /** Linear RGB at birth and at death. */
  readonly r0: number;
  readonly g0: number;
  readonly b0: number;
  readonly r1: number;
  readonly g1: number;
  readonly b1: number;
  /** Peak opacity. */
  readonly alpha: number;
  /** Upward acceleration (m/s²); negative = falls. */
  readonly buoyancy: number;
  /** Velocity relaxes toward the wind at this rate (1/s). */
  readonly drag: number;
  /** Optional initial extension along the emission path, in world space. */
  readonly axis?: { readonly x: number; readonly y: number; readonly z: number };
  readonly stretchM?: number;
  readonly fadeInS?: number;
  /** Surface altitude for ground-contact particles only. */
  readonly floorY?: number;
}

export interface ParticleEnv {
  readonly windX: number;
  readonly windY: number;
  readonly windZ: number;
}

export interface ParticleVisual {
  size: number;
  r: number;
  g: number;
  b: number;
  alpha: number;
}

const FIELDS = [
  'px', 'py', 'pz', 'vx', 'vy', 'vz', 'age', 'life', 'size0', 'size1',
  'r0', 'g0', 'b0', 'r1', 'g1', 'b1', 'alpha', 'buoy', 'drag',
  'ax', 'ay', 'az', 'rise', 'floor',
] as const;
type Field = (typeof FIELDS)[number];

export type ParticlePool = Record<Field, Float32Array | Float64Array> & {
  readonly capacity: number;
  alive: number;
  cursor: number;
};

/** Fraction of life spent fading in. */
const FADE_IN = 0.08;

export function createParticlePool(capacity: number, previous?: ParticlePool): ParticlePool {
  const pool = { capacity, alive: 0, cursor: 0 } as ParticlePool;
  // At the distant end of the course, rounding positions to float32 on every
  // integration step can swallow a whole frame of drift. Quantise at upload.
  for (const f of FIELDS) pool[f] = f === 'px' || f === 'py' || f === 'pz'
    ? new Float64Array(capacity) : new Float32Array(capacity);
  if (!previous?.alive || capacity === 0) return pool;

  // Only on a budget change. Stable sort preserves circular spawn order for equal ages.
  const live: number[] = [];
  for (let k = 0; k < previous.capacity; k++) {
    const i = (previous.cursor + k) % previous.capacity;
    if (isAlive(previous, i)) live.push(i);
  }
  live.sort((a, b) => previous.age[b]! - previous.age[a]!);
  for (const i of live.slice(-capacity)) {
    for (const field of FIELDS) pool[field][pool.alive] = previous[field][i]!;
    pool.alive++;
  }
  pool.cursor = pool.alive === capacity ? 0 : pool.alive;
  return pool;
}

export const isAlive = (p: ParticlePool, i: number): boolean => (p.life[i] ?? 0) > 0;

/** Adds a particle; when full, replaces the oldest-spawned live one. */
export function spawnParticle(p: ParticlePool, s: ParticleSpec): number {
  let slot = -1;
  for (let k = 0; p.alive < p.capacity && k < p.capacity; k++) {
    const i = (p.cursor + k) % p.capacity;
    if (!isAlive(p, i)) {
      slot = i;
      break;
    }
  }
  if (slot < 0) slot = p.cursor;
  else p.alive++;
  p.cursor = (slot + 1) % p.capacity;
  p.px[slot] = s.x;
  p.py[slot] = s.y;
  p.pz[slot] = s.z;
  p.vx[slot] = s.vx;
  p.vy[slot] = s.vy;
  p.vz[slot] = s.vz;
  p.age[slot] = 0;
  p.life[slot] = Math.max(1e-3, s.lifeS);
  p.size0[slot] = s.startSize;
  p.size1[slot] = s.endSize;
  p.r0[slot] = s.r0;
  p.g0[slot] = s.g0;
  p.b0[slot] = s.b0;
  p.r1[slot] = s.r1;
  p.g1[slot] = s.g1;
  p.b1[slot] = s.b1;
  p.alpha[slot] = s.alpha;
  p.buoy[slot] = s.buoyancy;
  p.drag[slot] = s.drag;
  p.ax[slot] = (s.axis?.x ?? 0) * (s.stretchM ?? 0);
  p.ay[slot] = (s.axis?.y ?? 0) * (s.stretchM ?? 0);
  p.az[slot] = (s.axis?.z ?? 0) * (s.stretchM ?? 0);
  p.rise[slot] = s.fadeInS ?? s.lifeS * FADE_IN;
  p.floor[slot] = s.floorY ?? -1e6;
  return slot;
}

/** Closed form of dv/dt = drag × (wind − v) + buoyancy. Also handles partial birth frames. */
export function advanceParticle(p: ParticlePool, i: number, dt: number, env: ParticleEnv) {
  if (dt <= 0) return;
  const age = p.age[i]! + dt;
  if (age >= p.life[i]!) {
    p.life[i] = 0;
    p.alive--;
    return;
  }
  p.age[i] = age;
  const drag = p.drag[i]!;
  const relax = -Math.expm1(-drag * dt);
  const travel = drag > 0 ? relax / drag : dt;
  const lift = drag > 0 ? (dt - travel) / drag : 0.5 * dt * dt;
  const dx = p.vx[i]! - env.windX, dy = p.vy[i]! - env.windY, dz = p.vz[i]! - env.windZ;
  p.px[i] = p.px[i]! + env.windX * dt + dx * travel;
  p.py[i] = p.py[i]! + env.windY * dt + dy * travel + p.buoy[i]! * lift;
  p.pz[i] = p.pz[i]! + env.windZ * dt + dz * travel;
  p.vx[i] = p.vx[i]! - dx * relax;
  p.vy[i] = p.vy[i]! - dy * relax + p.buoy[i]! * travel;
  p.vz[i] = p.vz[i]! - dz * relax;
}

export function stepParticles(p: ParticlePool, dt: number, env: ParticleEnv): void {
  if (p.alive === 0 || dt <= 0) return;
  for (let i = 0; i < p.capacity; i++) {
    if (isAlive(p, i)) advanceParticle(p, i, dt, env);
  }
}

export function clearParticles(p: ParticlePool): void {
  p.life.fill(0);
  p.alive = 0;
  p.cursor = 0;
}

/** Size/colour/opacity of particle i at its current age. Writes into `out` when given (no allocation). */
export function particleVisual(p: ParticlePool, i: number, out: ParticleVisual = { size: 0, r: 0, g: 0, b: 0, alpha: 0 }): ParticleVisual {
  const t = Math.min(1, p.age[i]! / p.life[i]!);
  const grow = 1 - (1 - t) * (1 - t);
  out.size = p.size0[i]! + (p.size1[i]! - p.size0[i]!) * grow;
  out.r = p.r0[i]! + (p.r1[i]! - p.r0[i]!) * t;
  out.g = p.g0[i]! + (p.g1[i]! - p.g0[i]!) * t;
  out.b = p.b0[i]! + (p.b1[i]! - p.b0[i]!) * t;
  const fadeIn = Math.min(1, p.age[i]! / Math.max(0.001, p.rise[i]!));
  out.alpha = p.alpha[i]! * fadeIn * Math.pow(1 - t, 1.5);
  return out;
}
