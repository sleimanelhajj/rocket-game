import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createUiStateStore } from './stores';
import { HighlandRun, circuit } from './highland';
import {
  createDistanceWorld,
  createWorldFromHeightmap,
  parseHeightmapAsset,
  parseTerrainMasks,
  type HeightmapMeta,
} from '@/sim/world';
const bytes = (file: string) => new Uint8Array(readFileSync('public/assets/' + file)).buffer;
const meta = JSON.parse(readFileSync('public/assets/terrain/island-01.json', 'utf8')) as HeightmapMeta;
const world = createDistanceWorld(
  createWorldFromHeightmap(
    meta,
    parseHeightmapAsset(meta, bytes('terrain/island-01.u16')),
    parseTerrainMasks(meta.masks!, meta.verticesPerSide, bytes('terrain/' + meta.masks!.file)),
  ),
);
it('enters a separate driving mode, then returns to flight without a career', () => {
  const ui = createUiStateStore();
  ui.drive();
  expect(ui.screen.peek()).toBe('drive');
  ui.toMenu();
  ui.play();
  expect(ui.screen.peek()).toBe('flight');
  expect(ui.distanceMode.peek()).toBe(false);
});
it('fits a closed 12 gate circuit to the actual dry valley and leaves space for its shoulders', () => {
  expect(circuit.gates).toHaveLength(12);
  for (const p of circuit.samples) {
    expect(world.groundHeightAt(p.x, p.z)).toBeGreaterThan(1);
    expect(circuit.onRoad(p.x, p.z)).toBe(true);
  }
  expect(circuit.onRoad(0, 0)).toBe(false);
});
it('keeps both paved edges on the road between widely spaced samples', () => {
  const a = circuit.samples[10]!,
    b = circuit.samples[11]!;
  const dx = b.x - a.x,
    dz = b.z - a.z,
    length = Math.hypot(dx, dz);
  for (const side of [-1, 1]) {
    const x = (a.x + b.x) / 2 + (side * 7.9 * dz) / length;
    const z = (a.z + b.z) / 2 - (side * 7.9 * dx) / length;
    expect(circuit.onRoad(x, z, 10)).toBe(true);
    expect(circuit.onRoad(x, z, 7)).toBe(false);
  }
});
it('coasts, steers, pauses, recovers and resets', () => {
  const run = new HighlandRun(world);
  const start = run.z;
  for (let i = 0; i < 120; i++) run.step(1 / 60, 1, 0, false);
  expect(run.z).toBeLessThan(start - 5);
  const h = run.heading;
  run.step(1 / 60, 1, 1, false);
  expect(run.heading).toBeGreaterThan(h);
  run.paused = true;
  const t = run.time;
  run.step(1, 1, 0, false);
  expect(run.time).toBe(t);
  run.paused = false;
  run.recover();
  expect(run.time).toBeCloseTo(t + 3);
  expect(run.speed).toBe(0);
  run.restart();
  expect(run.time).toBe(0);
  expect(run.passed).toBe(0);
});
it('requires every gate in order and freezes a finish', () => {
  const run = new HighlandRun(world);
  const cross = (index: number) => {
    const p = circuit.gates[index]!;
    run.x = p.x;
    run.z = p.z;
    run.step(1 / 60, 1, 0, false);
  };
  cross(2);
  expect(run.passed).toBe(0);
  circuit.gates.forEach((_, i) => cross(i));
  expect(run.finished).toBe(true);
  const t = run.time;
  run.step(1, 1, 0, false);
  expect(run.time).toBe(t);
});
it('can drive a complete lap through all twelve arches on the shipped terrain', () => {
  const r = new HighlandRun(world);
  const points = circuit.samples;
  let i = points.indexOf(circuit.start);
  for (let tick = 0; tick < 12000 && !r.finished; tick++) {
    let p = points[i]!;
    for (let j = 0; j < 10 && Math.hypot(p.x - r.x, p.z - r.z) < 19; j++) {
      i = (i + 1) % points.length;
      p = points[i]!;
    }
    const error = Math.atan2(p.x - r.x, r.z - p.z) - r.heading;
    const angle = Math.atan2(Math.sin(error), Math.cos(error));
    r.step(1 / 60, r.speed > 22 ? 0 : 1, Math.max(-1, Math.min(1, angle * 2.45)), false);
  }
  expect(r.finished).toBe(true);
  expect(r.time).toBeLessThan(200);
});
it('ships a standalone compact wagon with four wheel pivots', async () => {
  const glb = bytes('models/ridge-4x4.glb');
  expect(glb.byteLength).toBeLessThan(650000);
  const { scene } = await new GLTFLoader().parseAsync(glb, '');
  for (const id of ['Body', 'FrontL', 'FrontR', 'RearL', 'RearR'])
    expect(scene.getObjectByName(id)).toBeTruthy();
});
