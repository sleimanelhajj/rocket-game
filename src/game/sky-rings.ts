import { signal } from '@preact/signals';
type Point = { x: number; y: number; z: number };
type SkyGate = Point & { radius: number; reward: number };
// North, side offset, height above pad, radius and first-link award.
const layout = [
  [28, 0, 6, 4.8, 2],
  [64, 0, 4.5, 4, 3],
  [135, -3, 16, 8, 5],
  [230, 6, 28, 12, 7],
  [420, 18, 55, 20, 10],
  [720, -14, 90, 28, 15],
  [1200, 25, 155, 46, 25],
  [2150, 95, 260, 70, 40],
  [3900, -105, 380, 108, 60],
  [6800, -420, 590, 155, 90],
  [12000, 100, 850, 215, 140],
  [21000, 1050, 1400, 320, 200],
] as const;
const blank = { count: 0, combo: 0, bonus: 0, total: layout.length };
export class SkyRings {
  readonly gates: SkyGate[];
  readonly score = signal(blank);
  readonly cursor = signal(0);
  next = 0;
  constructor(pad: { x: number; z: number; heightM: number }, ground: (x: number, z: number) => number) {
    this.gates = layout.map(([north, side, rise, radius, reward]) => {
      const x = pad.x + side,
        z = pad.z - north;
      return { x, z, y: Math.max(pad.heightM + rise, ground(x, z) + radius + 0.4), radius, reward };
    });
  }
  reset() {
    this.next = 0;
    this.cursor.value = 0;
    this.score.value = blank;
  }
  advance(a: Point, b: Point) {
    if (b.z >= a.z) return;
    for (let g = this.gates[this.next]; g && b.z <= g.z; g = this.gates[this.next]) {
      this.cursor.value = ++this.next;
      const t = (g.z - a.z) / (b.z - a.z);
      const x = a.x + t * (b.x - a.x) - g.x,
        y = a.y + t * (b.y - a.y) - g.y;
      const old = this.score.peek();
      if (t >= 0 && x * x + y * y <= g.radius * g.radius) {
        const combo = Math.min(3, old.combo + 1);
        this.score.value = { ...old, combo, count: old.count + 1, bonus: old.bonus + g.reward * combo };
      } else if (old.combo) this.score.value = { ...old, combo: 0 };
    }
  }
}
