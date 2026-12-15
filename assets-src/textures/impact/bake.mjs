/**
 * Original cosmetic plume atlas. Run node assets-src/textures/impact/bake.mjs from
 * the repository root with Node 22+. No runtime bake, external sources or packages.
 * X right, Y down, Z into the image. Distances and time here are unitless art controls.
 */
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
import { crc32, deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

const size = 224,
  depth = 96,
  cols = 16,
  width = size * cols,
  stride = width * 3 + 1;
const frames = 64;
const clamp = (n) => Math.max(0, Math.min(n, 1));
const smooth = (n) => n * n * (3 - 2 * n);
const lerp = (a, b, t) => a + t * (b - a);

// Build a periodic fractal field, with finer octaves introducing sharper ridges.
const cells = 128;
function interpolate(volume, n, x, y, z) {
  const mask = n - 1;
  const u = Math.floor(x),
    v = Math.floor(y),
    w = Math.floor(z);
  const fx = x - u,
    fy = y - v,
    fz = z - w;
  const i = u & mask,
    j = (u + 1) & mask;
  const a = (v & mask) * n,
    b = ((v + 1) & mask) * n;
  const c = (w & mask) * n * n,
    d = ((w + 1) & mask) * n * n;
  return lerp(
    lerp(lerp(volume[i + a + c], volume[j + a + c], fx), lerp(volume[i + b + c], volume[j + b + c], fx), fy),
    lerp(lerp(volume[i + a + d], volume[j + a + d], fx), lerp(volume[i + b + d], volume[j + b + d], fx), fy),
    fz,
  );
}
function turbulence() {
  let seed = 17371;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296) * 2 - 1;
  const field = new Float32Array(cells ** 3);
  for (let n = 8, gain = 1; n <= cells; n *= 2, gain *= 0.56) {
    const grid = Float32Array.from({ length: n ** 3 }, random);
    const coords = Float32Array.from({ length: cells }, (_, i) => {
      const f = (i * n) / cells;
      return Math.floor(f) + smooth(f % 1);
    });
    let i = 0;
    for (const z of coords)
      for (const y of coords)
        for (const x of coords) {
          const value = interpolate(grid, n, x, y, z);
          field[i++] += gain * (value + 0.35 * (Math.abs(value) - 0.23));
        }
  }
  return field;
}

function renderClip(variant) {
  const field = turbulence();
  const sample = (x, y, z) => interpolate(field, cells, x, y, z);
  const area = size * size;
  const density = new Float32Array(area * depth);
  const emission = new Float32Array(area * depth);
  const sun = new Float32Array(area * depth);
  const atlas = new Uint8Array(stride * size * 4);
  for (let frame = 0; frame < frames; frame++) {
    const t = frame / (frames - 1);
    const spin = 0.72 + variant * 0.15;
    let i = 0;
    // Trace back through a rolling meridian. Warp at two scales to form lacy edges.
    for (let k = 0; k < depth; k++) {
      const z = ((k + 0.5) * 2) / depth - 1;
      for (let row = 0; row < size; row++) {
        const y = ((row + 0.5) * 2) / size - 1;
        for (let col = 0; col < size; col++, i++) {
          const x = ((col + 0.5) * 2) / size - 1;
          const dist2 = x * x + y * y + z * z;
          if (dist2 > 0.95) continue;
          const radius = Math.sqrt(x * x + z * z + 0.001);
          const roll = (spin * (0.11 + 1.55 * t)) / (1 + 5 * ((radius - 0.43) ** 2 + y * y));
          const c = Math.cos(roll),
            s = Math.sin(roll);
          const scale = (0.43 + (radius - 0.43) * c + y * s) / radius;
          const u = 68 + 41 * variant + 40 * x * scale;
          const v = 16 - 23 * variant + 40 * (y * c - (radius - 0.43) * s) + 7 * t;
          const w = 9 + 9 * variant + 40 * z * scale;
          const a = sample(u, v, w);
          const b = sample(v + 21, w + 51, u + 75);
          const h = sample(w + 15, u - 63, v + 18);
          const detail = sample(u * 2.23 + 8 * h, v * 2.23 + 8 * a, w * 2.23 + 8 * b);
          const folds = sample(u * 1.24 + 11 * b, v * 1.24 + 9 * h, w * 1.24 + 11 * a);
          const ridges = Math.abs(folds + 0.28 * detail);
          const d = Math.sqrt(dist2) + 0.13 * a + 0.126 * b + 0.09 * h + 0.16 * ridges + 0.04 * detail;
          const edge = smooth(clamp((0.95 - dist2) * 5));
          density[i] = edge * smooth(clamp((0.755 - d) * 6.5)) * (0.27 + 0.38 * clamp(a + 0.5));
          emission[i] = clamp(
            0.68 + 0.26 * h - 0.19 * b - 0.19 * a - 0.42 * ridges + 0.12 * detail - 0.54 * (d - 0.56),
          );
        }
      }
    }
    // Accumulate optical depth along oblique light rays entering from upper left.
    const jump = area + size * 2 + 1;
    for (let i = 0; i < sun.length; i++) {
      const inside = i >= area && i % size !== 0 && i % area >= 2 * size;
      sun[i] = (inside ? sun[i - jump] : 0) + density[i];
    }
    const start = (frame % cols) * size * 3 + Math.floor(frame / cols) * size * stride;
    for (let j = 0; j < area; j++) {
      let visibility = 1,
        light = 0,
        heat = 0;
      for (let i = j; i < density.length && visibility > 0.001; i += area) {
        const d = density[i];
        if (d <= 0) continue;
        const weight = d * visibility;
        light += weight * (0.13 + 0.87 * Math.exp(-0.74 * (sun[i] - 0.5 * d)));
        heat += weight * emission[i];
        visibility -= weight;
      }
      const p = start + (j % size) * 3 + Math.floor(j / size) * stride + 1;
      atlas[p] = Math.round(255 * (1 - visibility));
      atlas[p + 1] = Math.round(255 * light);
      atlas[p + 2] = Math.round(255 * heat);
    }
  }
  return atlas;
}

function chunk(type, data) {
  const payload = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(payload.length + 8);
  out.writeUInt32BE(data.length);
  payload.copy(out, 4);
  out.writeUInt32BE(crc32(payload), payload.length + 4);
  return out;
}
if (isMainThread) {
  const clips = await Promise.all(
    [0, 1, 2, 3].map(
      (variant) =>
        new Promise((resolve, reject) => {
          const worker = new Worker(new URL(import.meta.url), { workerData: variant });
          worker.once('message', resolve).once('error', reject);
        }),
    ),
  );
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(width, 4);
  header[8] = 8;
  header[9] = 2;
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.concat(clips))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  mkdirSync('public/assets/textures/impact', { recursive: true });
  writeFileSync('public/assets/textures/impact/plumes.png', png);
} else {
  const result = renderClip(workerData);
  parentPort.postMessage(result, [result.buffer]);
}
