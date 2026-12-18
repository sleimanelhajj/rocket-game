import { Vector3 } from 'three/webgpu';
import { createRng } from '@/core';
import { EFFECTS_CONFIG } from '@/config/effects';
import { createParticlePool, stepParticles } from './particle-pool';
import { createTrail } from './trail';

const wind = { windX: 1.32, windY: 0, windZ: 0.99 };

function capture(fps: number) {
  const smoke = createParticlePool(256);
  const fire = createParticlePool(128);
  const trail = createTrail(EFFECTS_CONFIG.trail, wind);
  const rng = createRng(19);
  const s = {
    nozzle: new Vector3(0, 20, 52000),
    throttle: 1,
    engineOn: true,
    exhaustDir: new Vector3(0, 0, 1),
    velocity: new Vector3(0, 0, -240),
  };
  trail.emit(s, 0, rng, smoke, fire);
  for (let i = 1; i <= fps; i++) {
    s.nozzle.z = 52000 - (240 * i) / fps;
    stepParticles(smoke, 1 / fps, wind);
    trail.emit(s, 1 / fps, rng, smoke, fire);
  }
  return smoke;
}

it('builds a dense white exhaust trail at full boost without more puffs', () => {
  const p = capture(60);
  expect(Math.min(...p.alpha.slice(0, p.alive))).toBeGreaterThan(0.6);
  expect(Math.min(p.r0[0]!, p.g0[0]!, p.b0[0]!)).toBeGreaterThan(1);
  expect(Math.min(p.r1[0]!, p.g1[0]!, p.b1[0]!)).toBeGreaterThan(0.9);
  expect(p.alive).toBe(150);
});

it('ages each puff from its own crossing, with equivalent motion at 30 and 144 Hz far from the origin', () => {
  const a = capture(30),
    b = capture(144);
  expect(a.alive).toBe(150);
  expect(a.alive).toBe(b.alive);
  for (let i = 0; i < a.alive; i++) {
    expect(a.age[i]).toBeCloseTo(1 - (i + 1) / 150, 4);
    expect(a.age[i]).toBeCloseTo(b.age[i] ?? 0, 4);
    expect(a.px[i]).toBeCloseTo(b.px[i] ?? 0, 3);
    expect(a.pz[i]).toBeCloseTo(b.pz[i] ?? 0, 3);
  }
});

it('pauses without spawns and never bridges two burns across a gap', () => {
  const smoke = createParticlePool(256);
  const fire = createParticlePool(128);
  const trail = createTrail(EFFECTS_CONFIG.trail, wind);
  const rng = createRng(7);
  const s = {
    nozzle: new Vector3(0, 20, 0),
    throttle: 1,
    engineOn: true,
    exhaustDir: new Vector3(0, 0, 1),
    velocity: new Vector3(0, 0, -240),
  };
  trail.emit(s, 0.1, rng, smoke, fire);
  const before = smoke.alive;
  s.nozzle.z = -310;
  trail.emit(s, 0, rng, smoke, fire);
  expect(smoke.alive).toBe(before);
  trail.emit({ ...s, engineOn: false }, 0.1, rng, smoke, fire);
  s.nozzle.z = -610;
  trail.emit(s, 0.1, rng, smoke, fire);
  expect(smoke.alive - before).toBe(3);
});
