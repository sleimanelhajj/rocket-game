/** Seeded, absolute-time animation for one ground contact. Spec: rocket-effects.md §2.13–14. */
import { clamp, type Rng } from '@/core';
import { courseBurstFor, EFFECTS_CONFIG } from '@/config/effects';
import type { CourseTarget } from '@/config/target-course';
import type { Point3 } from './emitters';

type Kind = 'cloud' | 'dust' | 'fleck';
const cfg = EFFECTS_CONFIG.groundImpact;
const wind = EFFECTS_CONFIG.trail.windMps;
export const IMPACT_COUNT = (cfg.clouds + cfg.dust + cfg.flecks) * 1.5;

/** Local offset from contact. Keep the flare in frame for hits on the edges of large buildings. */
export function secondaryPulse(at: Point3, hit: CourseTarget) {
  const dx = hit.road ? 0 : hit.x - at.x;
  const dz = hit.road ? 0 : hit.z - at.z;
  const towardCentre = 8 / Math.max(8, Math.hypot(dx, dz));
  const floor = Math.min(0, hit.y - at.y);
  return {
    style: courseBurstFor(hit.model),
    x: dx * towardCentre,
    y: hit.road ? 0 : Math.max(-5, floor + Math.min(3, hit.size[1] * 0.55)),
    z: dz * towardCentre,
    floor,
  };
}
type Pulse = ReturnType<typeof secondaryPulse>;

function billow(kind: Kind, index: number, count: number, rng: Rng, secondary?: Pulse) {
  const angle = ((index + rng.range(-0.4, 0.4)) / count) * 2 * Math.PI;
  const cloud = kind === 'cloud';
  const dust = kind === 'dust';
  const style = secondary?.style;
  const spread = style?.spread ?? 1;
  const reach = dust ? rng.range(...cfg.dustRadius) : cloud ? rng.range(0.2, 3.7) : rng.range(4, 12);
  // Broad central lobes lift higher than the small ones breaking away around the edge.
  const size = cloud
    ? rng.range(5.2, 7.6) - reach * 0.72
    : dust
      ? rng.range(2.5, 4.5)
      : rng.range(0.05, 0.18);
  const lift = cloud
    ? index % 6 === 0
      ? rng.range(0.55, 0.89)
      : rng.range(3.6, 5.6) - reach * 0.65
    : dust
      ? rng.range(0.39, 0.87)
      : rng.range(6, 17);
  const cool = rng.range(...cfg.coolS);
  const seed = rng.next();
  return {
    kind,
    secondary,
    core: cloud && index === 0,
    detail: false,
    handoff: Infinity,
    fadeForRubble: false,
    floor: 0,
    delay: (style?.delay ?? 0) + (cloud && index % 6 !== 0 ? 0.02 + seed * 0.11 : 0),
    dx: reach * spread * Math.cos(angle),
    dz: reach * spread * Math.sin(angle),
    lift: dust ? lift : lift * (style?.rise ?? 1),
    cool,
    seed,
    diameter: size * (dust ? spread : Math.sqrt(spread)),
    streak: 1,
    rotation: 0,
    x: 0,
    y: 0,
    z: 0,
    size: 0,
    alpha: 0,
    heat: 0,
    depth: 0,
  };
}
type Billow = ReturnType<typeof billow>;

export function createBillows(rng: Rng, pulse?: Pulse): Billow[] {
  const group: Billow[] = [];
  function add(kind: Kind, count: number, secondary?: Pulse) {
    for (let i = 0; i < count; i++) {
      const b = billow(kind, i, count, rng, secondary);
      b.floor = pulse?.floor ?? 0;
      if (pulse && !secondary && kind === 'cloud') b.handoff = pulse.style.delay;
      b.fadeForRubble = !!pulse?.style.masonry;
      if (b.core) b.diameter = Math.max(b.diameter, b.fadeForRubble ? 9.5 : 6.8);
      b.detail = !!pulse && group.length % 3 === 2;
      group.push(b);
    }
  }
  add('cloud', cfg.clouds);
  add('dust', cfg.dust);
  add('fleck', cfg.flecks);
  if (pulse) {
    add('cloud', cfg.clouds / 2, pulse);
    add('dust', cfg.dust / 2, pulse);
    add('fleck', cfg.flecks / 2, pulse);
  }
  return group;
}

/** Stop vertical billboards cutting hard lines into the surface. Overhead they stay round. */
export function dustHeight(width: number, clearance: number, upY: number) {
  return Math.min(width, (2 * Math.max(0, clearance - 0.04)) / Math.max(1e-6, upY));
}

const saturate = (v: number) => clamp(v, 0, 1);
const backToFront = (a: Billow, b: Billow) => b.depth - a.depth;

/** All positions, including the eye, are relative to impact. No integration or per-frame spawns. */
export function sampleBillows(group: Billow[], age: number, eye: Point3) {
  // Screen basis for orienting the hot flecks. Use a stable right vector directly overhead.
  const r = Math.hypot(eye.x, eye.z);
  const d = Math.max(1e-6, Math.hypot(r, eye.y));
  const rx = r ? eye.z / r : 1;
  const rz = r ? -eye.x / r : 0;
  for (const b of group) {
    const t = Math.max(0, age - b.delay);
    const style = b.secondary?.style;
    if (b.kind === 'cloud') {
      const cloudGrow = 1 - Math.exp(-4.6 * t);
      const spread = 0.1 + 0.9 * cloudGrow;
      const swirl = 0.26 * cloudGrow * Math.sin(b.seed * 6 + t * 3.1);
      const drift = t * cloudGrow * (0.79 + b.seed * 0.28);
      b.x = b.dx * spread + b.dz * swirl + wind[0] * drift;
      b.y = 0.46 + b.lift * (0.52 * cloudGrow + 0.42 * t) + (b.lift > 1 ? 0.78 * t * t * b.seed : 0);
      b.z = b.dz * spread - b.dx * swirl + wind[2] * drift;
      const opening = b.core ? 0.68 : 0.19;
      b.size = b.diameter * (opening + (0.87 - opening) * cloudGrow + 0.125 * t);
      b.heat = (saturate(1.32 - (1.32 * t) / b.cool) + 0.5 * saturate(1 - 7 * t)) * (style?.heat ?? 1);
      b.alpha = 0.98 * saturate((4.5 - t) / 3);
      // Thin the first cloud as the next flash opens behind it in the chase view.
      const veil = saturate((b.handoff + 0.07 - age) / 0.14);
      b.heat *= veil;
      b.alpha *= 0.06 + 0.94 * veil;
    } else if (b.kind === 'dust') {
      const dustGrow = 1 - Math.exp(-3.8 * t);
      const curl = 0.08 * dustGrow * Math.sin(t * 4 + b.seed * 6);
      const drift = 0.45 * t * dustGrow;
      b.x = b.dx * dustGrow + b.dz * curl + wind[0] * drift;
      b.y = 0.1 + b.lift * dustGrow;
      b.z = b.dz * dustGrow - b.dx * curl + wind[2] * drift;
      b.size = b.diameter * (0.15 + dustGrow + 0.14 * t);
      b.alpha = saturate(t * 12) * saturate((2.3 - t) / 2.8) * (0.42 + 0.56 * b.seed);
      b.heat = 0;
    } else {
      const fleckGrow = 1 - Math.exp(-2.4 * t);
      b.x = b.dx * fleckGrow;
      b.y = 0.35 + t * (b.lift - 13 * t);
      b.z = b.dz * fleckGrow;
      b.size = b.diameter;
      b.heat = b.seed > 0.55 ? 1.6 * saturate(1 - t * 1.7) : 0;
      b.alpha = saturate((b.y + (b.secondary?.y ?? 0) - b.floor) * 3) * saturate((1.3 - t) * 4);
      const speed = 2.4 * (1 - fleckGrow);
      const vx = speed * (rx * b.dx + rz * b.dz);
      const vy = ((b.lift - 26 * t) * r + speed * eye.y * (rz * b.dx - rx * b.dz)) / d;
      b.rotation = Math.atan2(vy, vx);
      b.streak = 1 + b.heat * Math.min(5, 0.27 * Math.hypot(vx, vy));
    }
    b.x += b.secondary?.x ?? 0;
    b.z += b.secondary?.z ?? 0;
    b.y += b.kind === 'dust' ? b.floor : (b.secondary?.y ?? 0);
    if (b.fadeForRubble) b.alpha *= saturate((1.35 - t) * 2.2);
    if (age < b.delay) b.alpha = b.heat = 0;
    // The camera looks at the contact point. Sort along its view axis, including overhead views.
    b.depth = -(eye.x * b.x + eye.y * b.y + eye.z * b.z);
  }
  group.sort(backToFront);
}
