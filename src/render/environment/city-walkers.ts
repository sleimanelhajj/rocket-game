import type { CitySite } from '@/config/city-sites';
export interface StreetImpact {
  x: number;
  y: number;
  z: number;
  reach: number;
  time: number;
  elapsed: number;
}
type Walk = CitySite['walkers'][number];
/** A deterministic path can be sampled at any replay time, including the instant of contact. */
export function walkerPose(
  route: Walk,
  index: number,
  time: number,
  blast?: StreetImpact,
  ground = 0,
): { x: number; z: number; yaw: number; fall: number; scale: number } {
  const speed = 1.2 + (index % 5) * 0.12;
  const length = Math.hypot(route.dx, route.dz);
  const phase = (((blast?.time ?? time) * speed + index * 19.7) / length) % 2;
  let u = 1 - Math.abs(1 - phase),
    direction = phase < 1 ? 1 : -1;
  let fall = 0,
    scale = 1;
  if (blast) {
    const dx = route.x + u * route.dx - blast.x,
      dz = route.z + u * route.dz - blast.z;
    const distance = Math.hypot(dx, ground + 0.9 - blast.y, dz);
    if (distance <= blast.reach) {
      const age = Math.max(0, blast.elapsed - distance / 150);
      fall = (Math.min(1, age * 2.5) * Math.PI) / 2;
      scale = Math.min(1, Math.max(0, (1.5 - age) * 3));
    } else if (distance < blast.reach + 95) {
      direction = dx * route.dx + dz * route.dz >= 0 ? 1 : -1;
      u = Math.max(0, Math.min(1, u + (direction * Math.max(0, blast.elapsed - 0.12) * 4.8) / length));
    } else return walkerPose(route, index, blast.time + blast.elapsed, undefined, ground);
  }
  return {
    x: route.x + u * route.dx,
    z: route.z + u * route.dz,
    yaw: Math.atan2(direction * route.dx, direction * route.dz),
    fall,
    scale,
  };
}
