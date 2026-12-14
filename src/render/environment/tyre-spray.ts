/** Share the existing smoke shader. One small pool serves both tyres and all surfaces. */
import { createParticleLayer } from '../effects/particle-layer';
import { clearParticles, createParticlePool, spawnParticle, stepParticles } from '../effects/particle-pool';
import { createRng } from '@/core';
import type { EffectsLevel } from '@/config/graphics';
import type { HighlandRun } from '@/game/highland';

const rates = { low: 0, medium: 8, high: 14, ultra: 21 };
export function tyreSpray(level: EffectsLevel) {
  const layer = createParticleLayer(44, 'smoke');
  const pool = createParticlePool(44),
    rng = createRng(872);
  const breeze = { windX: 0.55, windY: 0, windZ: 0.24 };
  let carry = 0;
  function update(run: HighlandRun, y: number, dt: number, wet: number, braking: boolean, cut: boolean) {
    if (cut) {
      clearParticles(pool);
      carry = 0;
    }
    stepParticles(pool, dt, breeze);
    const intensity = run.road ? Math.max(wet, braking ? 0.48 : 0) : 1;
    const speed = Math.min(1, Math.abs(run.speed) / 12);
    carry += rates[level] * intensity * speed * dt;
    const c = Math.cos(run.heading),
      s = Math.sin(run.heading);
    for (; carry >= 1; carry--) {
      for (const side of [-1, 1]) {
        const r = 0.92 * side;
        spawnParticle(pool, {
          x: run.x + c * r - s * 1.6,
          y: y + 0.18,
          z: run.z + s * r + c * 1.6,
          vx: rng.range(-1, 1) - s,
          vy: rng.range(0.5, 1.5),
          vz: rng.range(-1, 1) + c,
          lifeS: rng.range(0.55, 1.05),
          startSize: 0.48,
          endSize: 2.5,
          r0: 0.39,
          g0: 0.29 + 0.13 * wet,
          b0: 0.16 + 0.34 * wet,
          r1: 0.6,
          g1: 0.53,
          b1: 0.46 + 0.2 * wet,
          alpha: 0.45 * speed,
          buoyancy: -0.28,
          drag: 1.65,
        });
      }
    }
    layer.sync(pool);
  }
  return { mesh: layer.mesh, update, dispose: layer.dispose };
}
