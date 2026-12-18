/** Shared village layout used by the scene and saved damage. See building-damage.md. */
import { createRng } from '@/core';
import type { WorldQuery } from '@/sim/world/types';
import { plotBuildings, curve, heading, lanes, type Plot } from './civilian-sites';
export interface Ornament {
  model: string;
  x: number;
  z: number;
  yaw: number;
  scale?: number;
  pitch?: number;
  lift?: number;
  slope?: number;
}

/** Street-facing courtyards, property lines, orchards and lane-side hedges. */
export function dressVillage(p: Plot, world: Pick<WorldQuery, 'groundHeightAt'>) {
  const rng = createRng(p.x * 113 + p.z);
  const props: Ornament[] = [];
  const plants: Ornament[] = [];
  function bush(x: number, z: number, size = 1) {
    plants.push({
      model: rng.next() < 0.5 ? 'Bush_A' : 'Bush_B',
      x,
      z,
      yaw: rng.next() * 6.28,
      scale: size * rng.range(0.73, 1.41),
    });
  }
  function tree(x: number, z: number, stature = 1) {
    plants.push({
      model: 'Garden_' + 'BCE'[Math.floor(rng.next() * 3)],
      x,
      z,
      yaw: rng.next() * 6.28,
      scale: stature * rng.range(0.55, 1.04),
    });
  }
  function meadow(x: number, z: number) {
    const species =
      rng.next() > 0.72
        ? rng.next() > 0.5
          ? 'Grass_Daisy'
          : 'Grass_Buttercup'
        : rng.next() > 0.5
          ? 'Grass_C'
          : 'Grass_A';
    for (let i = 0; i < 5; i++)
      plants.push({
        model: species,
        x: x + rng.range(-0.55, 0.55),
        z: z + rng.range(-0.55, 0.55),
        scale: rng.range(0.9, 1.75),
        yaw: rng.range(0, Math.PI * 2),
      });
  }
  const buildings = plotBuildings(p);
  for (const b of buildings) {
    const side = Math.sign(b.x - curve(p, b.z - p.z));
    if (Math.abs(b.x - curve(p, b.z - p.z)) > 50) {
      if (p.kind === 'wind') continue;
      // A shed on the inward edge of the threshing yard.
      const x = b.x - 25 * side,
        z = b.z + side * 12;
      if (Math.abs(world.groundHeightAt(x - 6, z) - world.groundHeightAt(x + 6, z)) < 2.1)
        props.push({ model: 'Shed', x, z, yaw: side > 0 ? Math.PI : 0 });
      for (let i = 0; i < 7; i++) tree(x + rng.range(-11, 11), b.z - side * rng.range(19, 26));
      for (let i = 0; i < 13; i++) {
        const wx = b.x - side * (i * 4 + 4),
          wz = b.z - side * 17;
        const pitch = Math.atan((world.groundHeightAt(wx + 2, wz) - world.groundHeightAt(wx - 2, wz)) / 4);
        props.push({ model: 'GardenWall', x: wx, z: wz, yaw: 0, pitch });
        if (rng.next() < 0.85) bush(wx, wz - side * 1.6, 1.65);
      }
      continue;
    }
    const c = Math.cos(b.yaw),
      s = Math.sin(b.yaw);
    function point(u: number, v: number) {
      return { x: b.x + c * u + s * v, z: b.z - s * u + c * v };
    }
    const depth = rng.range(11.5, 17.4);
    const model = rng.next() < 0.56 ? 'GardenWall' : 'SplitRail';
    const shed = rng.next() < 0.48;
    for (const k of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const a = point(k * (5 + i * 4), depth);
        const rise =
          world.groundHeightAt(a.x + c * 2, a.z - s * 2) - world.groundHeightAt(a.x - c * 2, a.z + s * 2);
        props.push({ ...a, model, yaw: b.yaw, pitch: Math.atan(rise / 4) });
      }
      if (rng.next() > 0.23) {
        // Keep the gable windows open to the street. Plant the smaller
        // fruit trees behind the house and outside the shed footprint.
        const a = point(k * rng.range(5, 10), rng.range(-15, -11));
        tree(a.x, a.z, 0.74);
      }
      for (let i = 0; i < 11; i++) {
        const a = point(k * rng.range(3.7, 15.1), depth - rng.range(0.91, 2.2));
        bush(a.x, a.z, 1.68);
        meadow(a.x, a.z);
      }
      // Hedge returns and divided rear kitchen gardens break up the gaps
      // between houses without encroaching on the adjacent driveways.
      const end = point(k * 16.9, -15.8 + Math.sin(b.z) * 1.8);
      tree(end.x, end.z);
      if (k < 0 && shed) continue;
      for (let i = 0; i < 7; i++) {
        const a = point(k * 15, depth - 2 - 4 * i);
        const rise =
          world.groundHeightAt(a.x + 2 * s, a.z + 2 * c) - world.groundHeightAt(a.x - 2 * s, a.z - 2 * c);
        props.push({ ...a, model, yaw: b.yaw - Math.PI / 2, pitch: Math.atan(rise / 4) });
        const hedge = point(k * 16.4, depth - 2 - 4 * i);
        if (rng.next() < 0.68) bush(hedge.x, hedge.z, 1.52);
        meadow(hedge.x, hedge.z);
      }
      for (let i = 0; i < 13; i++) {
        const verge = point(k * rng.range(3.8, 12), rng.range(7, depth + 3.7));
        meadow(verge.x, verge.z);
      }
      if (rng.next() < 0.7) {
        const a = point(k * 13, depth + 1.8);
        tree(a.x, a.z, 0.82);
      }
    }
    if (shed)
      props.push({
        model: side < 0 ? 'Byre' : 'Shed',
        ...point(-14.5, -5),
        yaw: b.yaw + (Math.cos(b.z) > 0.1 ? 0 : side * Math.PI * 0.5),
      });
  }
  for (const side of [-1, 1]) {
    const end = curve(p, side * 448);
    const z = p.z + side * 448;
    if (
      p.kind !== 'wind' &&
      Math.abs(world.groundHeightAt(end + 6, z) - world.groundHeightAt(end - 6, z)) < 1.5
    )
      props.push({ model: 'Shed', x: end, z, yaw: heading(p, side * 448) + (side > 0 ? Math.PI : 0) });
    for (let i = 0; i < 12; i++) tree(end + rng.range(-15, 15), z + side * rng.range(7, 18));
  }
  for (let t = -388.8; t < 394; t += 2.4) {
    const yaw = heading(p, t);
    if (lanes[p.kind].some((v) => Math.abs(t - v) < 10)) continue;
    const x = curve(p, t),
      z = p.z + t;
    if (Math.abs(t - 48 * Math.round(t / 48)) < 1.18)
      props.push({ model: 'Utility', x: x - 9, z, yaw: yaw - Math.PI / 2 });
    if (p.kind === 'village' && Math.abs(t) < 210 && Math.abs(t - 36 * Math.round(t / 36)) < 1.18)
      props.push({ model: 'Lamp', x: x + 7.4, z, yaw: yaw - Math.PI / 2 });
    for (const k of [-1, 1]) {
      if (
        buildings.some(
          (b) => Math.abs(b.z - z + Math.sin(heading(p, b.z - p.z)) * k * 21) < 5 && Math.sign(b.x - x) === k,
        )
      )
        continue;
      const edge = x + (k * 5.84) / Math.cos(yaw);
      meadow(edge, z);
      if (rng.next() < 0.37) meadow(edge + k * rng.range(1, 3.6), z);
      if (rng.next() < 0.24) bush(edge + k * rng.range(1.45, 3.7), z, 0.92);
    }
    if (Math.abs(t) < 211 && buildings.some((b) => Math.abs(b.z - z) < 22)) continue;
    const side = Math.sin(t * 0.039) > 0 ? 1 : -1;
    if (rng.next() < 0.11) tree(x + side * rng.range(11, 17), z);
    if (rng.next() < 0.76) bush(x + side * rng.range(7, 11), z, 1.54);
  }
  const lane = lanes[p.kind][0]!;
  const bx = curve(p, lane) + 58,
    bz = p.z + lane + Math.sin(58 / 27) * 3.5;
  const slope = (world.groundHeightAt(bx + 3.5, bz) - world.groundHeightAt(bx - 3.5, bz)) / 7;
  props.push({ model: 'Bridge', x: bx, z: bz, yaw: Math.PI / 2, lift: 0.23, slope: -Math.atan(slope) });
  for (const side of [-1, 1])
    for (let i = 0; i < 16; i++) bush(bx + rng.range(-2, 2), bz + side * rng.range(3, 11));
  return { props, plants };
}

/** Follow actual field seams, leaving intermittent gaps for access and sight lines. */
