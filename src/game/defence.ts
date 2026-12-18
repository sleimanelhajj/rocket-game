import { signal } from '@preact/signals';
import type { CourseTarget } from '@/config/target-course';
import type { WorldQuery } from '@/sim/world/types';

const types = [
  { model: 'Tank', name: 'Incoming tank', height: 0, size: [8, 5, 15], reward: 55 },
  { model: 'Apache', name: 'AH-64 helicopter', height: 22, size: [14, 6, 16], reward: 100 },
  { model: 'Falcon', name: 'F-16 fighter', height: 49, size: [16, 7, 19], reward: 175 },
] as const;
const SHOTS = [
  { at: 6, damage: 10 },
  { at: 3, damage: 11 },
  { at: 0, damage: 13 },
];
const FLIGHT_S = 1.5;
type Threat = { firing?: boolean; name: string; seconds: number; hull: number; reward: number };
// Time between appearances includes the previous approach. See campaign-flight.md.
const INTERVALS_S = [180, 240, 300] as const;
/** One optional moving prop. Flight and workshop share the same campaign clock. */
export function createDefence(world: WorldQuery & { launchPad: { x: number; z: number } }) {
  const incoming = signal<Threat | null>(null);
  let current: CourseTarget | undefined;
  let started = false;
  let nextS: number = INTERVALS_S[0];
  let wave = 0,
    integrity = 100,
    remaining = 0,
    total = 1,
    base = 0;
  let volley: number | undefined;
  function position(workshop = false) {
    const cfg = types[wave % 3]!;
    const fraction = remaining / total;
    const north = remaining <= 8 ? 40 + remaining * 6 : 88 + ((base - 88) * (remaining - 8)) / (total - 8);
    const east =
      Math.sin(fraction * 2.8) * (wave % 2 === 0 ? -1 : 1) * Math.min(north * 0.35, base * 0.12, 150);
    const x = world.launchPad.x + east,
      z = world.launchPad.z - north;
    const y = world.groundHeightAt(x, z) + cfg.height;
    if (!current)
      current = {
        ...cfg,
        id: -wave - 1,
        x,
        y,
        z,
        north,
        east,
        range: north,
        reward: cfg.reward * (1 + Math.floor(wave / 3)),
      };
    else Object.assign(current, { x, y, z, north, east, range: north });
    const seconds = Math.ceil(remaining);
    const shot = workshop
      ? undefined
      : SHOTS.find(({ at }) => remaining > at + 1e-8 && remaining <= at + FLIGHT_S);
    volley = shot ? 1 - (remaining - shot.at) / FLIGHT_S : undefined;
    const firing = volley !== undefined;
    if (
      incoming.peek()?.firing !== firing ||
      incoming.peek()?.seconds !== seconds ||
      incoming.peek()?.hull !== integrity
    )
      incoming.value = { firing, seconds, name: cfg.name, hull: integrity, reward: current.reward };
  }
  function clear() {
    current = undefined;
    volley = undefined;
    incoming.value = null;
  }
  function spawn(tier: number) {
    total = remaining = 32 + tier * 4;
    nextS = INTERVALS_S[(wave + 1) % INTERVALS_S.length]!;
    base = [165, 440, 1050, 2150, 3840][tier] ?? 165;
    position();
  }
  return {
    incoming,
    get volley() {
      return volley;
    },
    get target() {
      return current;
    },
    reset() {
      started = false;
      nextS = INTERVALS_S[0];
      wave = 0;
      integrity = 100;
      clear();
    },
    begin() {
      started = true;
      if (integrity === 0) {
        integrity = 100;
        clear();
      }
    },
    hit() {
      const reward = current?.reward ?? 0;
      if (current) {
        wave++;
        integrity = Math.min(100, integrity + 15);
        clear();
      }
      return reward;
    },
    tick(dt: number, tier: number, workshop = false) {
      if (!started || integrity === 0 || dt <= 0 || !Number.isFinite(dt)) return false;
      nextS -= dt;
      if (!current && nextS <= 1e-8) {
        const elapsed = Math.max(0, -nextS);
        spawn(tier);
        nextS -= elapsed;
        dt = elapsed;
      }
      if (!current) return false;
      const before = remaining;
      remaining -= dt;
      if (!workshop)
        for (const { at, damage } of SHOTS) {
          if (before > at + 1e-8 && remaining <= at + 1e-8) integrity = Math.max(0, integrity - damage);
        }
      if (remaining > 1e-8 && integrity > 0) {
        position(workshop);
        return false;
      }
      wave++;
      clear();
      if (workshop) return false;
      if (!integrity) {
        incoming.value = { name: 'Platform offline', seconds: 0, hull: 0, reward: 0 };
        return true;
      }
      return false;
    },
  };
}
