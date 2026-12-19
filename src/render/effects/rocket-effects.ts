/**
 * Rocket effects composition: smoke trail, nozzle fire, launch blast, impact explosion/splash, flash light.
 * Render-only; driven by app.ts from sim events. Spec: docs/specs/rocket-effects.md
 */
import { DirectionalLight, Group, PointLight, Vector3, type Scene, type Texture } from 'three/webgpu';
import { createRng, type Rng } from '@/core';
import { createSceneryImpact } from '../environment/scenery-impact';
import type { Career } from '@/config/career';
import { impactStyle, EFFECTS_CONFIG, type EffectsConfig, type EffectsTierSettings } from '@/config/effects';
import type { CourseTarget } from '@/config/target-course';
import type { SkyState } from '@/config/sky-weather';
import type { CrashCause } from '@/sim/missile/types';
import { blastParticles, explosionParticles, padDust, type Burst, type Point3 } from './emitters';
import { createTrail } from './trail';
import { createRadiance } from './exhaust-radiance';
import { createImpactDetail } from './impact-detail';
import { createShockwave } from './ground-shockwave';
import { createGroundImpact } from './ground-impact';
import { createImpactLight } from './impact-light';
import { secondaryPulse } from './impact-billows';
import { createHeat, updateHeat, type HeatState } from './heat-shimmer';
import {
  clearParticles,
  createParticlePool,
  spawnParticle,
  stepParticles,
  type ParticlePool,
} from './particle-pool';
import { createParticleLayer, type ParticleLook } from './particle-layer';

export interface RocketEffectsState {
  readonly engineOn: boolean;
  /** 'cruise' (turbofan) leaves a narrower white trail and no nozzle fire. Default 'booster'. */
  readonly propulsion?: 'booster' | 'cruise' | 'off';
  readonly throttle: number;
  readonly nozzle: Vector3;
  /** Unit vector the exhaust leaves in (opposite the nose). */
  readonly exhaustDir: Vector3;
  readonly velocity: Vector3;
}

export interface RocketEffects {
  readonly root: Group;
  /** Resolves after decoding the local plume sheet or selecting the fallback. */
  readonly ready: Promise<void>;
  readonly sheet: Texture;
  readonly buildingDamaged: boolean;
  /** Seed of the last accepted impact. Capture it after crashed() for playback. */
  readonly impactSeed: number;
  readonly heat: HeatState | undefined;
  /** True only on the frame when a course prop's secondary burst starts. */
  update(state: RocketEffectsState, dtS: number, eye?: Point3): boolean;
  launched(groundPoint: Point3): void;
  crashed(
    cause: CrashCause | 'shockwave' | 'intercept',
    at: Point3,
    hit?: CourseTarget | null,
    levels?: Career['levels'],
    nuclear?: boolean,
    impact?: { velocity: Vector3; seed?: number; directHQ?: number },
  ): void;
  reset(): void;
  setWeather(state: SkyState): void;
  setTier(tier: EffectsTierSettings): void;
  /** Live particle counts (debug/tests). */
  counts(): { smoke: number; fire: number };
  dispose(): void;
}

function makeLayers(tier: EffectsTierSettings, cfg: EffectsConfig, look: ParticleLook, previous?: Layers) {
  const fireCap = Math.max(16, Math.round(tier.particleBudget * 0.35));
  const smokeCap = Math.max(32, tier.particleBudget - fireCap);
  const smoke = createParticleLayer(smokeCap, 'smoke', 1, look);
  const fire = createParticleLayer(fireCap, 'fire', cfg.fireIntensity, look);
  const smokePool = createParticlePool(smokeCap, previous?.smokePool);
  const firePool = createParticlePool(fireCap, previous?.firePool);
  return {
    smoke,
    fire,
    smokePool,
    firePool,
    sync(eye?: Point3) {
      smoke.sync(smokePool, eye);
      fire.sync(firePool);
    },
    dispose() {
      smoke.mesh.removeFromParent();
      fire.mesh.removeFromParent();
      smoke.dispose();
      fire.dispose();
    },
  };
}

interface Layers {
  readonly smokePool: ParticlePool;
  readonly firePool: ParticlePool;
}

type Flash = Pick<EffectsConfig['light'], 'flashIntensity' | 'flashDecayS' | 'flashRangeM'>;

// The existing buffers hold the full plume and fragment spray even on smaller presets.
const replayDetail = { low: 'medium', medium: 'high', high: 'ultra', ultra: 'ultra' } as const;

export function createRocketEffects(
  scene: Scene,
  tier: EffectsTierSettings,
  cfg: EffectsConfig = EFFECTS_CONFIG,
  groundHeightAt?: (x: number, z: number) => number,
): RocketEffects {
  const root = new Group();
  root.name = 'rocket-effects';
  const heat = createHeat();
  const sun = scene.getObjectByName('sun');
  const lightDirection = new Vector3(0, 1, 0);
  const lighting = createImpactLight(sun instanceof DirectionalLight ? sun : undefined);
  const scenery = createSceneryImpact(scene);
  const groundImpact = createGroundImpact(lighting, lightDirection);
  const detail = createImpactDetail(cfg.surface, groundImpact.tile, lighting, groundHeightAt);
  const wave = createShockwave(cfg.pressureFront, detail.groundPlane);
  const radiance = createRadiance(groundImpact.tile, cfg.radiance);
  const look = {
    tile: groundImpact.tile,
    lightDirection,
    low: tier.level === 'low',
    get groundAge() {
      return groundImpact.age;
    },
  };
  let layers = makeLayers(tier, cfg, look);
  let level = tier.level ?? 'medium';
  const flash = new PointLight(cfg.light.color, 0, cfg.light.flashRangeM, 2);
  flash.name = 'event-light';
  flash.castShadow = false;
  root.add(
    wave.mesh,
    detail.group,
    detail.mark,
    radiance.mesh,
    flash,
    groundImpact.mesh,
    layers.smoke.mesh,
    layers.fire.mesh,
  );
  scene.add(root);

  const [windX, windY, windZ] = cfg.trail.windMps;
  const wind = { windX, windY, windZ };
  const trail = createTrail(cfg.trail, wind);
  let flashT = Infinity;
  let pulse: ReturnType<typeof secondaryPulse> | undefined;
  let flashStyle: Flash = cfg.light;
  let rng: Rng = createRng(1);
  let seed = 1;
  let impactSeed = 0;
  let replayingImpact = false;
  let launched = false,
    ended = false;
  const lastEye = new Vector3();
  const incoming = new Vector3();

  function addBurst(b: Burst) {
    b.smoke.forEach((p) => spawnParticle(layers.smokePool, p));
    b.fire.forEach((p) => spawnParticle(layers.firePool, p));
  }
  function startFlash(at: Point3, style: Flash) {
    flashStyle = style;
    flash.color.setHex(cfg.light.color);
    flash.position.set(at.x, at.y + 2, at.z);
    flash.distance = style.flashRangeM;
    flashT = 0;
  }
  // Keep the light object and shadow setup constant. Only its position, range and energy change.
  function updateLight(s: RocketEffectsState, dt: number) {
    flashT += dt;
    let propBurst = false;
    if (pulse && flashT >= pulse.style.delay) {
      propBurst = true;
      const { x, y, z } = groundImpact.mesh.position;
      flash.position.set(x + pulse.x, y + pulse.y + 1, z + pulse.z);
      flashT -= pulse.style.delay;
      pulse = undefined;
    }
    flash.intensity = 0;
    if (!tier.engineLight) return propBurst;
    if (flashT < flashStyle.flashDecayS * 4) {
      flash.intensity = flashStyle.flashIntensity * Math.exp(-flashT / flashStyle.flashDecayS);
    } else if (!ended && s.engineOn && s.propulsion !== 'off') {
      flash.position.copy(s.nozzle).addScaledVector(s.exhaustDir, 0.48);
      const cruise = s.propulsion === 'cruise';
      flash.distance = cruise ? cfg.radiance.rangeM : cfg.light.distanceM;
      flash.intensity = (cruise ? cfg.radiance.spillIntensity : cfg.light.intensity) * s.throttle;
    }
    return propBurst;
  }

  return {
    root,
    get impactSeed() {
      return impactSeed;
    },
    ready: groundImpact.ready,
    get buildingDamaged() {
      return scenery.buildingDamaged;
    },
    get sheet() {
      return groundImpact.sheet;
    },
    get heat() {
      return tier.shimmer ? heat : undefined;
    },
    setWeather(sky) {
      lighting.setWeather(sky);
    },
    update(s, dt, eye) {
      if (eye) lastEye.copy(eye);
      if (sun instanceof DirectionalLight)
        lightDirection.subVectors(sun.position, sun.target.position).normalize();
      const impactLevel = replayingImpact ? replayDetail[level] : level;
      groundImpact.update(dt, eye, impactLevel, detail.groundPlane);
      detail.update(dt, impactLevel);
      wave.update(dt);
      scenery.update(dt);
      stepParticles(layers.smokePool, dt, wind);
      stepParticles(layers.firePool, dt, wind);
      if (!ended) {
        if (s.velocity.lengthSq() > 1) incoming.copy(s.velocity).normalize();
        if (tier.shimmer) updateHeat(heat, s, dt, cfg);
        radiance.update(s, dt);
        trail.emit(s, dt, rng, layers.smokePool, layers.firePool);
      }
      layers.sync(eye);
      return updateLight(s, dt);
    },
    launched(at) {
      if (launched || ended) return;
      launched = true;
      rng = createRng(++seed);
      radiance.launch();
      addBurst(blastParticles(rng, at, cfg));
      for (const p of padDust(rng, at, tier.dustPuffs, cfg.dust)) spawnParticle(layers.smokePool, p);
      startFlash(at, cfg.ignition);
    },
    crashed(cause, at, hit, levels, nuclear, impact) {
      if (ended) return;
      ended = true;
      // Trail emission varies with the frame history. Give each impact its own stream.
      impactSeed = impact?.seed ?? ++seed;
      replayingImpact = impact?.seed !== undefined;
      const impactRng = createRng(impactSeed);
      if (impact) incoming.copy(impact.velocity).normalize();
      heat.strength = flash.intensity = 0;
      flashT = Infinity;
      radiance.reset();
      trail.reset();
      if (cause === 'ground') {
        pulse = hit ? secondaryPulse(at, hit) : undefined;
        const { scale, power, reach, scar } = impactStyle(levels, nuclear);
        const floor = Math.min(0, (groundHeightAt?.(at.x, at.z) ?? hit?.y ?? at.y) - at.y);
        detail.start(at, false, floor, scar, incoming, scale);
        if (nuclear || (levels?.warhead ?? 0) >= cfg.pressureFront.minWarhead) wave.start(at, floor, reach);
        scenery.start(
          at,
          reach,
          power,
          hit?.model === 'Safehouse' || hit?.model === 'Command' ? hit.id : undefined,
          impact?.directHQ,
        );
        startFlash(at, {
          ...cfg.groundImpact,
          flashIntensity: cfg.groundImpact.flashIntensity * scale * scale,
          flashRangeM: cfg.groundImpact.flashRangeM * scale,
        });
        flash.color.setHex(0xff3515);
        flash.position.y += 1.25 * (scale - 1);
        groundImpact.start(at, impactRng, pulse, scale, floor, incoming, scenery.buildingDamaged);
        return;
      } else if (cause === 'water') {
        detail.start(at, true);
      }
      const burst = explosionParticles(impactRng, cause === 'shockwave' ? 'ground' : cause, at, cfg);
      addBurst(burst);
      if (burst.flash) startFlash(at, cfg.light);
    },
    reset() {
      incoming.set(0, 0, 0);
      replayingImpact = false;
      launched = ended = false;
      flash.color.setHex(cfg.light.color);
      groundImpact.reset();
      scenery.reset();
      detail.reset();
      wave.mesh.visible = false;
      radiance.reset();
      trail.reset();
      heat.strength = heat.timeS = 0;
      clearParticles(layers.smokePool);
      clearParticles(layers.firePool);
      layers.sync();
      flashT = Infinity;
      pulse = undefined;
      flash.intensity = 0;
    },
    setTier(t) {
      level = t.level ?? 'medium';
      tier = t;
      if (!tier.engineLight) flash.intensity = 0;
      if (!tier.shimmer) heat.strength = 0;
      const low = level === 'low';
      if (look.low === low && t.particleBudget === layers.smokePool.capacity + layers.firePool.capacity)
        return;
      look.low = low;
      const next = makeLayers(t, cfg, look, layers);
      next.sync(lastEye);
      layers.dispose();
      layers = next;
      root.add(layers.smoke.mesh, layers.fire.mesh);
    },
    counts: () => ({ smoke: layers.smokePool.alive, fire: layers.firePool.alive }),
    dispose() {
      scene.remove(root);
      layers.dispose();
      detail.dispose();
      wave.dispose();
      radiance.dispose();
      groundImpact.dispose();
      scenery.reset();
      flash.dispose();
    },
  };
}
