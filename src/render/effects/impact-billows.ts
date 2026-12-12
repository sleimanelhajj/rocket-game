/** Seeded, absolute-time animation for one ground contact. Spec: rocket-effects.md §2.13. */
import { clamp, type Rng } from '@/core';
import { EFFECTS_CONFIG } from '@/config/effects';
import type { Point3 } from './emitters';

type Kind = 'cloud' | 'dust' | 'fleck';
const cfg = EFFECTS_CONFIG.groundImpact;
export const IMPACT_COUNT = cfg.clouds + cfg.dust + cfg.flecks;

function billow(kind: Kind, index: number, count: number, rng: Rng) {
  const angle = ((index + rng.range(-0.4, 0.4)) / count) * 2 * Math.PI;
  const cloud = kind === 'cloud';
  const dust = kind === 'dust';
  const reach = dust ? rng.range(...cfg.dustRadius) : cloud ? rng.range(0.2, 3.7) : rng.range(4, 12);
  // Broad central lobes lift higher than the small ones breaking away around the edge.
  const size = cloud
    ? rng.range(5.2, 7.6) - reach * 0.72
    : dust
      ? rng.range(2.5, 4.5)
      : rng.range(0.05, 0.18);
  return {
    kind,
    dx: reach * Math.cos(angle),
    dz: reach * Math.sin(angle),
    lift: cloud
      ? index % 6 === 0
        ? rng.range(0.55, 0.89)
        : rng.range(3.6, 5.6) - reach * 0.65
      : dust
        ? rng.range(0.39, 0.87)
        : rng.range(6, 17),
    cool: rng.range(...cfg.coolS),
    seed: rng.next(),
    diameter: size,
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

export function createBillows(rng: Rng): Billow[] {
  const group: Billow[] = [];
  function add(kind: Kind, count: number) {
    for (let i = 0; i < count; i++) group.push(billow(kind, i, count, rng));
  }
  add('cloud', cfg.clouds);
  add('dust', cfg.dust);
  add('fleck', cfg.flecks);
  return group;
}

/** Stop vertical billboards cutting hard lines into the surface. Overhead they stay round. */
export function dustHeight(width: number, clearance: number, upY: number) {
  return Math.min(width, (2 * Math.max(0, clearance - 0.04)) / Math.max(1e-6, upY));
}

const saturate = (v: number) => clamp(v, 0, 1);
const backToFront = (a: Billow, b: Billow) => b.depth - a.depth;

/** All positions, including the eye, are relative to impact. No integration or per-frame spawns. */
export function sampleBillows(group: Billow[], t: number, eye: Point3) {
  const cloudGrow = 1 - Math.exp(-4.6 * t);
  const dustGrow = 1 - Math.exp(-3.8 * t);
  const fleckGrow = 1 - Math.exp(-2.4 * t);
  for (const b of group) {
    if (b.kind === 'cloud') {
      const spread = 0.1 + 0.9 * cloudGrow;
      b.x = b.dx * spread + 0.46 * t;
      b.y = 0.46 + b.lift * (0.52 * cloudGrow + 0.42 * t);
      b.z = b.dz * spread;
      b.size = b.diameter * (0.19 + 0.68 * cloudGrow + 0.125 * t);
      b.heat = saturate(1.32 - (1.32 * t) / b.cool);
      b.alpha = 0.98 * saturate((4.5 - t) / 3);
    } else if (b.kind === 'dust') {
      b.x = b.dx * dustGrow;
      b.y = 0.1 + b.lift * dustGrow;
      b.z = b.dz * dustGrow;
      b.size = b.diameter * (0.15 + dustGrow + 0.14 * t);
      b.alpha = saturate(t * 12) * saturate((2.3 - t) / 2.8) * (0.42 + 0.56 * b.seed);
      b.heat = 0;
    } else {
      b.x = b.dx * fleckGrow;
      b.y = 0.35 + t * (b.lift - 13 * t);
      b.z = b.dz * fleckGrow;
      b.size = b.diameter;
      b.heat = b.seed > 0.55 ? saturate(1 - t * 1.7) : 0;
      b.alpha = saturate(b.y * 3) * saturate((1.3 - t) * 4);
    }
    // The camera looks at the contact point. Sort along its view axis, including overhead views.
    b.depth = -(eye.x * b.x + eye.y * b.y + eye.z * b.z);
  }
  group.sort(backToFront);
}
