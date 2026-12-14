/**
 * Rocket effects composition: smoke trail, nozzle fire, launch blast, impact explosion/splash, flash light.
 * Render-only; driven by app.ts from sim events. Spec: docs/specs/rocket-effects.md
 */
import { Group, PointLight, Vector3, type Scene } from 'three/webgpu';
import { createRng, type Rng } from '@/core';
import { EFFECTS_CONFIG, type EffectsConfig, type EffectsTierSettings } from '@/config/effects';
import type { CourseTarget } from '@/config/target-course';
import type { CrashCause } from '@/sim/missile/types';
import { blastParticles, explosionParticles, padDust, separationParticles, trailSpawnCount, type Burst, type Point3 } from './emitters';
import { createImpactDetail } from './impact-detail';
import { createGroundImpact } from './ground-impact';
import { secondaryPulse } from './impact-billows';
import { createHeat, updateHeat, type HeatState } from './heat-shimmer';
import { clearParticles, createParticlePool, spawnParticle, stepParticles, type ParticlePool } from './particle-pool';
import { createParticleLayer, type ParticleLayer } from './particle-layer';

export interface RocketEffectsState {
  readonly engineOn: boolean;
  /** 'cruise' (turbofan) leaves only a faint haze and no nozzle fire. Default 'booster'. */
  readonly propulsion?: 'booster' | 'cruise' | 'off';
  readonly throttle: number;
  readonly nozzle: Vector3;
  /** Unit vector the exhaust leaves in (opposite the nose). */
  readonly exhaustDir: Vector3;
  readonly velocity: Vector3;
}

export interface RocketEffects {
  readonly root: Group;
  readonly heat: HeatState | undefined;
  /** True only on the frame when a course prop's secondary burst starts. */
  update(state: RocketEffectsState, dtS: number, eye?: Point3): boolean;
  launched(groundPoint: Point3): void;
  crashed(cause: CrashCause | 'shockwave', at: Point3, mode?: 'play' | 'distance', hit?: CourseTarget | null): void;
  boosterSeparated(at: Point3): void;
  reset(): void;
  setTier(tier: EffectsTierSettings): void;
  /** Live particle counts (debug/tests). */
  counts(): { smoke: number; fire: number };
  dispose(): void;
}

/** Fire layer gets this share of the particle budget. */
const FIRE_SHARE = 0.35;
/** Nozzle fire puffs per trail puff. */
const NOZZLE_FIRE_RATIO = 0.3;

interface Layers {
  readonly smokePool: ParticlePool;
  readonly firePool: ParticlePool;
  readonly smoke: ParticleLayer;
  readonly fire: ParticleLayer;
}

function makeLayers(tier: EffectsTierSettings, cfg: EffectsConfig, previous?: Layers): Layers {
  const fireCap = Math.max(16, Math.round(tier.particleBudget * FIRE_SHARE));
  const smokeCap = Math.max(32, tier.particleBudget - fireCap);
  return {
    smokePool: createParticlePool(smokeCap, previous?.smokePool),
    firePool: createParticlePool(fireCap, previous?.firePool),
    smoke: createParticleLayer(smokeCap, 'smoke'),
    fire: createParticleLayer(fireCap, 'fire', cfg.fireIntensity),
  };
}

export function createRocketEffects(scene: Scene, tier: EffectsTierSettings, cfg: EffectsConfig = EFFECTS_CONFIG): RocketEffects {
  const root = new Group();
  root.name = 'rocket-effects';
  let layers = makeLayers(tier, cfg);
  let dustCount = tier.dustPuffs;
  const heat = createHeat();
  let shimmer = tier.shimmer;
  const groundImpact = createGroundImpact();
  const detail = createImpactDetail();
  let level = tier.level ?? 'medium';
  root.add(detail.group);
  root.add(layers.smoke.mesh, layers.fire.mesh, groundImpact.mesh);

  const flash = new PointLight(cfg.light.color, 0, 0, 2);
  flash.castShadow = false;
  root.add(flash);
  let flashOn = tier.engineLight;
  let flashT = Infinity;
  let pulse: ReturnType<typeof secondaryPulse> | undefined;
  let flashStyle: Pick<EffectsConfig['light'], 'flashIntensity' | 'flashDecayS'> = cfg.light;

  let rng: Rng = createRng(1);
  let seed = 1;
  let carry = 0;
  let hasPrev = false;
  const prev = new Vector3();
  const tr = cfg.trail;
  const wind = { windX: tr.windMps[0], windY: tr.windMps[1], windZ: tr.windMps[2] };
  scene.add(root);

  const addBurst = (b: Burst): void => {
    b.smoke.forEach((p) => spawnParticle(layers.smokePool, p));
    b.fire.forEach((p) => spawnParticle(layers.firePool, p));
  };
  const startFlash = (at: Point3, on: boolean, style: typeof flashStyle = cfg.light): void => {
    pulse = undefined;
    flashStyle = style;
    if (!on) return;
    flash.position.set(at.x, at.y + 2, at.z);
    flashT = 0;
  };

  const emitTrail = (s: RocketEffectsState, dt: number): void => {
    if (!s.engineOn || s.propulsion === 'off') {
      hasPrev = false;
      return;
    }
    const cruise = s.propulsion === 'cruise';
    const alphaScale = cruise ? tr.cruiseAlphaScale : 1;
    const sizeScale = cruise ? tr.cruiseSizeScale : 1;
    if (!hasPrev) {
      prev.copy(s.nozzle);
      hasPrev = true;
      carry = 0;
    }
    const dist = prev.distanceTo(s.nozzle);
    const r = trailSpawnCount(carry, dist, dt, tr);
    carry = r.carry;
    const th = Math.max(0.2, s.throttle);
    for (let k = 0; k < r.count; k++) {
      const f = (k + rng.next()) / r.count; // spread along this frame's segment
      const x = prev.x + (s.nozzle.x - prev.x) * f;
      const y = prev.y + (s.nozzle.y - prev.y) * f;
      const z = prev.z + (s.nozzle.z - prev.z) * f;
      const ex = tr.exhaustSpeedMps * th * rng.range(0.5, 1);
      const j = 1.5;
      spawnParticle(layers.smokePool, {
        x, y, z,
        vx: s.velocity.x * tr.inheritVelocity + s.exhaustDir.x * ex + rng.range(-j, j),
        vy: s.velocity.y * tr.inheritVelocity + s.exhaustDir.y * ex + rng.range(-j, j),
        vz: s.velocity.z * tr.inheritVelocity + s.exhaustDir.z * ex + rng.range(-j, j),
        lifeS: tr.lifeS * rng.range(0.75, 1.25),
        startSize: tr.startSizeM * sizeScale * rng.range(0.8, 1.2),
        endSize: tr.endSizeM * sizeScale * rng.range(0.7, 1.3),
        r0: tr.startColor[0], g0: tr.startColor[1], b0: tr.startColor[2],
        r1: tr.endColor[0], g1: tr.endColor[1], b1: tr.endColor[2],
        alpha: tr.startAlpha * th * alphaScale,
        buoyancy: tr.buoyancyMps2,
        drag: tr.dragPerS,
      });
      if (!cruise && rng.next() < NOZZLE_FIRE_RATIO) {
        spawnParticle(layers.firePool, {
          x, y, z,
          vx: s.exhaustDir.x * ex, vy: s.exhaustDir.y * ex, vz: s.exhaustDir.z * ex,
          lifeS: rng.range(0.08, 0.2),
          startSize: 0.25, endSize: 0.8,
          r0: 1, g0: 0.8, b0: 0.45, r1: 0.9, g1: 0.25, b1: 0.05,
          alpha: 0.45 * th, buoyancy: 0, drag: 4,
        });
      }
    }
    prev.copy(s.nozzle);
  };

  return {
    root,
    get heat() { return shimmer ? heat : undefined; },
    update(s, dt, eye) {
      groundImpact.update(dt, eye, !flashOn);
      detail.update(dt, level);
      if (shimmer) updateHeat(heat, s, dt, cfg);
      stepParticles(layers.smokePool, dt, wind);
      stepParticles(layers.firePool, dt, wind);
      emitTrail(s, dt);
      layers.smoke.sync(layers.smokePool);
      layers.fire.sync(layers.firePool);
      flashT += dt;
      let propBurst = false;
      if (pulse && flashT >= pulse.style.delay) {
        propBurst = true;
        const { x, y, z } = groundImpact.mesh.position;
        flash.position.set(x + pulse.x, y + pulse.y + 1, z + pulse.z);
        flashT -= pulse.style.delay;
        pulse = undefined;
      }
      flash.intensity = flashOn && flashT < flashStyle.flashDecayS * 4
        ? flashStyle.flashIntensity * Math.exp(-flashT / flashStyle.flashDecayS)
        : 0;
      return propBurst;
    },
    launched(at) {
      rng = createRng(++seed);
      addBurst(blastParticles(rng, at, cfg));
      for (const p of padDust(rng, at, dustCount, cfg.dust)) spawnParticle(layers.smokePool, p);
      startFlash(at, flashOn);
      if (flashOn) flashT = cfg.light.flashDecayS * 1.5; // launch flash is a weaker, shorter one
    },
    crashed(cause, at, mode = 'play', hit) {
      hasPrev = false;
      if (cause === 'ground') {
        detail.start(at);
        if (mode === 'play' && level !== 'low') groundImpact.start(at, createRng(seed + 749));
      }
      if (mode === 'distance' && cause === 'ground') {
        startFlash(at, true, cfg.groundImpact);
        pulse = hit ? secondaryPulse(at, hit) : undefined;
        groundImpact.start(at, rng, pulse);
        return;
      }
      const b = explosionParticles(rng, cause === 'shockwave' ? 'ground' : cause, at, cfg);
      addBurst(b);
      startFlash(at, flashOn && b.flash);
    },
    boosterSeparated(at) {
      addBurst(separationParticles(rng, at, cfg));
    },
    reset() {
      groundImpact.reset();
      detail.reset();
      heat.strength = 0;
      heat.timeS = 0;
      clearParticles(layers.smokePool);
      clearParticles(layers.firePool);
      layers.smoke.sync(layers.smokePool);
      layers.fire.sync(layers.firePool);
      hasPrev = false;
      carry = 0;
      flashT = Infinity;
      pulse = undefined;
      flash.intensity = 0;
    },
    setTier(t) {
      level = t.level ?? 'medium';
      flashOn = t.engineLight;
      dustCount = t.dustPuffs;
      shimmer = t.shimmer;
      if (!shimmer) heat.strength = 0;
      if (t.particleBudget === layers.smokePool.capacity + layers.firePool.capacity) return;
      const next = makeLayers(t, cfg, layers);
      next.smoke.sync(next.smokePool);
      next.fire.sync(next.firePool);
      root.remove(layers.smoke.mesh, layers.fire.mesh);
      layers.smoke.dispose();
      layers.fire.dispose();
      layers = next;
      root.add(layers.smoke.mesh, layers.fire.mesh);
    },
    counts: () => ({ smoke: layers.smokePool.alive, fire: layers.firePool.alive }),
    dispose() {
      scene.remove(root);
      groundImpact.dispose();
      detail.dispose();
      layers.smoke.dispose();
      layers.fire.dispose();
      flash.dispose();
    },
  };
}
