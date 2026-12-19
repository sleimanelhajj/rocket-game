import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Vector3, type Mesh } from 'three/webgpu';
import { prepareBreakup, SETTLED } from './building-breakup';
import * as physics from './collapse-world';

const asset = async (file: string) =>
  (
    await new GLTFLoader().parseAsync(
      Uint8Array.from(readFileSync('public/assets/models/' + file + '.glb')).buffer,
      '',
    )
  ).scene;
const course = await asset('course-01');
const city = await asset('city');
type Sequence = NonNullable<Parameters<typeof prepareBreakup>[5]>;

function shot(name: string, sequence?: Sequence, simulate = false) {
  const hq = name === 'Pinnacle';
  const mesh = (hq ? city : course).getObjectByName(name) as Mesh;
  const task = prepareBreakup(
    mesh.geometry,
    name === 'Hangar' || name === 'Maintenance',
    false,
    hq ? 'civilian' : 'course',
    simulate,
    sequence,
  );
  let result = task.next();
  while (!result.done) result = task.next();
  const breakup = result.value;
  const pos = breakup.geometry.getAttribute('position');
  const point = (i: number) => new Vector3().fromBufferAttribute(pos, i);
  function nearest(x: number, y: number, z: number) {
    const p = new Vector3(x, y, z);
    let best = Infinity,
      index = 0;
    for (let i = 0; i < pos.count; i++) {
      const d = point(i).distanceToSquared(p);
      if (d < best) {
        best = d;
        index = i;
      }
    }
    expect(best).toBeLessThan(12);
    return () => point(index);
  }
  return {
    ...breakup,
    nearest,
    pos,
    frame: (time: number, full = true) => breakup.update(time, 0, 0, 1.5, 40, 0, full),
  };
}

afterEach(() => vi.restoreAllMocks());

it('tips the radar dish together before its rim tears free and replays the same fall', () => {
  const solver = vi.spyOn(physics, 'collapseWorld');
  const s = shot('Radar', 'radar', true);
  const left = s.nearest(-7.68, 12.8, 1),
    right = s.nearest(7.68, 12.8, 1);
  const lip = s.nearest(0, 6.4, 5.3);
  const mast = s.nearest(1.3, 4, -0.9);
  const anchor = mast();
  const radius = lip().distanceTo(left());
  const span = left().distanceTo(right());
  s.frame(0.32);
  expect(mast()).toEqual(anchor);
  s.frame(0.52);
  expect(solver).not.toHaveBeenCalled();
  expect(left().distanceTo(right())).toBeCloseTo(span, 4);
  expect(lip().distanceTo(left())).toBeCloseTo(radius, 4);
  expect(Math.abs(left().y - right().y)).toBeGreaterThan(5);
  s.frame(0.59999);
  const before = s.pos.array.slice();
  s.frame(0.6);
  expect(s.pos.array.every((v, i) => Math.abs(v - before[i]!) < 0.01)).toBe(true);
  s.frame(1.1);
  expect(Math.abs(left().distanceTo(right()) - span)).toBeGreaterThan(0.3);
  const airborne = right();
  s.frame(SETTLED);
  const rest = right();
  s.frame(1.1);
  expect(right()).toEqual(airborne);
  s.frame(Infinity);
  expect(right()).toEqual(rest);
  s.dispose();
});

it('ejects the maintenance leaves before the truss and crane cave in', () => {
  const s = shot('Maintenance', 'maintenance');
  const door = s.nearest(23, 9, 22),
    bridge = s.nearest(-12, 18, -11),
    truss = s.nearest(0, 20, 23);
  const start = bridge(),
    top = truss();
  s.frame(0.35);
  expect(door().z).toBeGreaterThan(26);
  expect(bridge()).toEqual(start);
  expect(truss()).toEqual(top);
  s.frame(1.35);
  expect(bridge().y).toBeLessThan(start.y - 4);
  expect(truss().y).toBeLessThan(top.y - 4);
  s.dispose();
});

it('throws both sliding doors ahead of the falling arch and leaves the runway fixed', () => {
  const s = shot('Hangar', 'hangar');
  const left = s.nearest(-34, 11, 22.4),
    right = s.nearest(34, 11, 22.4);
  const roof = s.nearest(0, 26, 22),
    paint = s.nearest(0, 0, 88);
  const top = roof(),
    pavement = paint();
  s.frame(0.35);
  expect(left().x).toBeLessThan(-35);
  expect(right().x).toBeGreaterThan(35);
  expect(left().z).toBeGreaterThan(26);
  expect(right().z).toBeGreaterThan(26);
  expect(roof()).toEqual(top);
  s.frame(1.1);
  expect(roof().y).toBeLessThan(24);
  s.frame(Infinity);
  expect(paint()).toEqual(pavement);
  s.dispose();
});

it('darkens blue glass, then releases the Pinnacle crown before the lower storeys', () => {
  const s = shot('Pinnacle', 'headquarters');
  const top = s.nearest(0, 180, 5),
    low = s.nearest(0, 8, 14);
  const base = low();
  const paint = s.geometry.getAttribute('color');
  let i = 0;
  while (i < paint.count && !(paint.getX(i) < 0.2 && paint.getZ(i) > paint.getY(i) + 0.025)) i++;
  const blue = paint.getZ(i);
  s.frame(0);
  expect(paint.getZ(i)).toBeCloseTo(blue * 0.3);
  s.frame(0.72);
  expect(top().y).toBeLessThan(177);
  expect(low()).toEqual(base);
  s.frame(SETTLED);
  expect(top().y).toBeLessThan(8);
  expect(low().y).toBeLessThan(6);
  s.dispose();
});

it('retains generic damage for partial radar strikes', () => {
  const a = shot('Radar'),
    b = shot('Radar', 'radar');
  a.frame(0.38, false);
  b.frame(0.38, false);
  expect(Buffer.from(a.pos.array.buffer)).toEqual(Buffer.from(b.pos.array.buffer));
  a.dispose();
  b.dispose();
});
