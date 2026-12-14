/** Highland Drive. The centre line doubles as the map and foliage clearance mask. */
import { CatmullRomCurve3, Vector3 } from 'three/webgpu';
import type { SandboxWorld } from '@/sim/world';
import { civilianPlots, plotBuildings } from '@/render/environment/civilian-plots';

const farm = civilianPlots.find((p) => p.kind === 'wind');
if (!farm) throw Error('Missing wind farm');
const base = farm;
const point = (t: number) => new Vector3(base.x + base.bend * Math.sin(t / 116), 0, base.z + t);
const key = (x: number, z: number) => Math.floor(x / 32) * 10000 + Math.floor(z / 32);
function makeCircuit() {
  // Follow the existing high street exactly, then loop back through the eastern hills.
  const street = Array.from({ length: 53 }, (_, i) => point(416 - i * 16));
  const loop = new CatmullRomCurve3([
    point(-416),
    point(-465),
    ...[
      [840, -554],
      [994, -581],
      [1112, -472],
      [1104, -272],
      [1220, -160],
      [1420, -202],
      [1500, -86],
      [1450, 78],
      [1290, 172],
      [1270, 333],
      [1360, 462],
      [1220, 589],
      [980, 530],
      [833, 578],
      [734, 534],
    ].map(([x, z]) => new Vector3(x!, 0, base.z + z!)),
    point(465),
    point(416),
  ]);
  loop.arcLengthDivisions = 1600;
  const back = loop.getSpacedPoints(Math.ceil(loop.getLength() / 6));
  const path = [...street, ...back.slice(1, -1)];
  let length = 0;
  const samples = path.map((p, i) => {
    const a = path[(i + path.length - 1) % path.length]!,
      b = path[(i + 1) % path.length]!;
    if (i) length += a.distanceTo(p);
    return { x: p.x, z: p.z, heading: Math.atan2(b.x - a.x, a.z - b.z), distance: length };
  });
  length += path.at(-1)!.distanceTo(path[0]!);
  const start = samples[6]!;
  const gates = Array.from({ length: 12 }, (_, i) => {
    if (i === 11) return start;
    const d = (start.distance + ((i + 1) * length) / 12) % length;
    return samples.find((p) => p.distance >= d) ?? samples[0]!;
  });
  // The long gaps on the wind farm street need continuous shoulders. Index segments once
  // so foliage placement and physics can measure distance without walking the whole route.
  const segments = samples.map(({ x, z }, i) => {
    const b = samples[(i + 1) % samples.length]!;
    const dx = b.x - x,
      dz = b.z - z;
    return { x, z, dx, dz, inv: 1 / (dx * dx + dz * dz) };
  });
  const grid = new Map<number, typeof segments>();
  const clearance = 16;
  for (const p of segments) {
    const minX = Math.floor((p.x + Math.min(0, p.dx) - clearance) / 32);
    const maxX = Math.floor((p.x + Math.max(0, p.dx) + clearance) / 32);
    const minZ = Math.floor((p.z + Math.min(0, p.dz) - clearance) / 32);
    const maxZ = Math.floor((p.z + Math.max(0, p.dz) + clearance) / 32);
    for (let x = minX; x <= maxX; x++)
      for (let z = minZ; z <= maxZ; z++) {
        const k = key(x * 32, z * 32);
        const list = grid.get(k) ?? [];
        list.push(p);
        grid.set(k, list);
      }
  }
  function onRoad(x: number, z: number, r = 8) {
    const nearby = grid.get(key(x, z));
    if (!nearby) return false;
    for (const p of nearby) {
      const u = x - p.x,
        v = z - p.z;
      const t = Math.max(0, Math.min(1, (u * p.dx + v * p.dz) * p.inv));
      if ((u - t * p.dx) ** 2 + (v - t * p.dz) ** 2 <= r * r) return true;
    }
    return false;
  }
  return { samples, gates, start, onRoad, length, returnIndex: street.length - 1 };
}
export const circuit = makeCircuit();
const obstacles = civilianPlots.flatMap((plot) =>
  plotBuildings(plot)
    .filter((b) => b.model !== 'Rotor')
    .map((b) => ({ ...b, radius: b.model === 'Turbine' ? 4 : b.model === 'GrainStore' ? 14 : 8 })),
);
const approach = (v: number, target: number, d: number) => v + Math.max(-d, Math.min(d, target - v));
export class HighlandRun {
  x = 0;
  z = 0;
  heading = 0;
  speed = 0;
  steer = 0;
  roll = 0;
  time = 0;
  passed = 0;
  paused = false;
  road = true;
  notice = '';
  noticeTime = 0;
  constructor(private world: Pick<SandboxWorld, 'groundHeightAt' | 'seaLevel'>) {
    this.restart();
  }
  get finished() {
    return this.passed === circuit.gates.length;
  }
  get next() {
    return circuit.gates[this.passed] ?? circuit.start;
  }
  private place() {
    const p = circuit.gates[this.passed - 1] ?? circuit.start;
    this.x = p.x;
    this.z = p.z;
    this.heading = p.heading;
    this.steer = this.speed = this.roll = 0;
    this.road = true;
  }
  restart() {
    this.time = this.passed = this.noticeTime = 0;
    this.paused = false;
    this.notice = '';
    this.place();
  }
  recover() {
    if (this.finished || this.paused) return;
    this.place();
    if (this.time) {
      this.time += 3;
      this.notify('Recovered  +3 s');
    }
  }
  private notify(s: string) {
    this.notice = s;
    this.noticeTime = 1.6;
  }
  step(dt: number, throttle: number, turn: number, brake: boolean) {
    if (this.paused || this.finished) return;
    if ((this.noticeTime -= dt) <= 0) this.notice = '';
    if (!this.time && !throttle) return;
    this.time += dt;
    this.road = circuit.onRoad(this.x, this.z, 10);
    const max = this.road ? 36 : 16;
    const decel = brake ? 29 : this.speed * throttle < 0 ? 21 : throttle ? 9 : 4;
    this.speed = approach(this.speed, brake ? 0 : throttle * (throttle < 0 ? 9 : max), decel * dt);
    this.steer = approach(this.steer, turn, dt * 5);
    this.heading +=
      this.steer * dt * Math.tanh(this.speed / 7) * (1.65 - 0.018 * Math.abs(this.speed)) * (brake ? 1.4 : 1);
    const delta = this.speed * dt;
    const x = this.x + Math.sin(this.heading) * delta,
      z = this.z - Math.cos(this.heading) * delta;
    if (
      this.world.groundHeightAt(x, z) < this.world.seaLevel + 0.4 ||
      Math.hypot(x - base.x, z - base.z) > 1750
    ) {
      this.recover();
      return;
    }
    if (
      obstacles.some((p) => Math.abs(x - p.x) < p.radius && (x - p.x) ** 2 + (z - p.z) ** 2 < p.radius ** 2)
    ) {
      this.speed *= -0.24;
      return;
    }
    this.x = x;
    this.z = z;
    this.roll += delta / 0.439;
    if (Math.hypot(x - this.next.x, z - this.next.z) < 12) {
      this.passed++;
      this.notify('Checkpoint  ' + this.passed + ' / 12');
    }
  }
}
