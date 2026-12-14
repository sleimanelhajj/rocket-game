/** One fractional crossing per puff. History belongs only to an uninterrupted burn. */
import { Vector3 } from 'three/webgpu';
import { lerp, type Rng } from '@/core';
import type { EffectsConfig } from '@/config/effects';
import type { RocketEffectsState } from './rocket-effects';
import { trailSpawnCount } from './emitters';
import { advanceParticle, spawnParticle, type ParticleEnv, type ParticlePool } from './particle-pool';

export function createTrail(tr: EffectsConfig['trail'], wind: ParticleEnv) {
  const previous = new Vector3();
  let primed = false,
    carry = 0;
  function reset() {
    primed = false;
    carry = 0;
  }

  function emit(s: RocketEffectsState, dt: number, rng: Rng, smoke: ParticlePool, fire: ParticlePool) {
    if (!s.engineOn || s.propulsion === 'off') return reset();
    if (!primed) {
      previous.copy(s.nozzle);
      primed = true;
    }
    if (dt <= 0) return;
    const distance = previous.distanceTo(s.nozzle);
    const r = trailSpawnCount(carry, distance, dt, tr);
    const steps = r.count + r.carry - carry;
    const cruise = s.propulsion === 'cruise';
    const th = Math.min(1, Math.max(0.2, s.throttle));
    const alpha = tr.startAlpha * th * (cruise ? tr.cruiseAlphaScale : 1);
    const size = cruise ? tr.cruiseSizeScale : 1;
    // A discontinuity or badly stalled frame must not cost more than a full pool.
    for (let k = Math.max(0, r.count - smoke.capacity); k < r.count; k++) {
      const t = Math.min(1, (k + 1 - carry) / steps);
      const x = lerp(previous.x, s.nozzle.x, t);
      const y = lerp(previous.y, s.nozzle.y, t);
      const z = lerp(previous.z, s.nozzle.z, t);
      const tail = dt * (1 - t);
      const ex = tr.exhaustSpeedMps * th * rng.range(0.66, 0.84);
      const component = (v: number, d: number) =>
        v * tr.inheritVelocity + d * ex + rng.range(-tr.jitterMps, tr.jitterMps);
      const { exhaustDir: axis, velocity: v } = s;
      const i = spawnParticle(smoke, {
        x,
        y,
        z,
        axis,
        stretchM: tr.stretchM,
        fadeInS: tr.riseS,
        vx: component(v.x, axis.x),
        vy: component(v.y, axis.y),
        vz: component(v.z, axis.z),
        lifeS: tr.lifeS * rng.range(0.82, 1.18),
        startSize: tr.startSizeM * size * rng.range(0.84, 1.16),
        endSize: tr.endSizeM * size * rng.range(0.74, 1.26),
        r0: tr.startColor[0],
        g0: tr.startColor[1],
        b0: tr.startColor[2],
        r1: tr.endColor[0],
        g1: tr.endColor[1],
        b1: tr.endColor[2],
        alpha: alpha * rng.range(0.82, 1.18),
        buoyancy: tr.buoyancyMps2,
        drag: tr.dragPerS,
      });
      advanceParticle(smoke, i, tail, wind);
      if (!cruise && rng.next() < 0.3) {
        const hot = spawnParticle(fire, {
          x,
          y,
          z,
          axis,
          stretchM: 1.1,
          vx: axis.x * ex,
          vy: axis.y * ex,
          vz: axis.z * ex,
          lifeS: rng.range(0.08, 0.2),
          startSize: 0.25,
          endSize: 0.8,
          r0: 1,
          g0: 0.72,
          b0: 0.25,
          r1: 0.9,
          g1: 0.21,
          b1: 0.03,
          alpha: 0.45 * th,
          buoyancy: 0,
          drag: 4,
        });
        advanceParticle(fire, hot, tail, wind);
      }
    }
    carry = r.carry;
    previous.copy(s.nozzle);
  }
  return { reset, emit };
}
