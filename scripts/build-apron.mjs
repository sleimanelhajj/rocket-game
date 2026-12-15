/** Offline only. Run node scripts/build-apron.mjs <folder with sharp 0.34.5>. */
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
const sharp = createRequire(resolve(process.argv[2] || '.', 'package.json'))('sharp');
const target = 'public/assets/textures/apron/';
mkdirSync(target, { recursive: true });
const size = 2048;
const load = (key) =>
  sharp('assets-src/highlands/concrete/' + key + '.jpg')
    .resize(size, size)
    .removeAlpha()
    .toColourspace('srgb')
    .raw()
    .toBuffer();
const [diff, nor, arm, height] = await Promise.all(['Diffuse', 'nor_gl', 'arm', 'Displacement'].map(load));
const write = (name, data, quality) =>
  sharp(data, { raw: { width: size, height: size, channels: 3 } })
    .webp({ quality, smartSubsample: true })
    .toFile(target + name + '.webp');
const clamp = (x) => Math.min(255, Math.max(0, Math.round(x)));
for (let i = 0; i < diff.length; i += 3) {
  const grain = 0.8 * height[i] + 0.6 * arm[i] - 173;
  for (let c = 0; c < 3; c++) diff[i + c] = clamp(130 + (diff[i + c] - 130) * 0.94 + grain * 0.38);
  // Red and green hold XY normal, blue carries scan roughness with exposed grain.
  nor[i + 2] = clamp(arm[i + 1] - (height[i] - 68) * 0.38);
}
const wear = Buffer.alloc(size * size * 3, 255);
let seed = 46879;
const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
const slash = (x, y, a, len, strength, branch = true) => {
  let drift = a;
  for (let i = 0; i < len; i++) {
    drift += (rand() - 0.5) * 0.46 + (a - drift) * 0.09;
    const angle = drift + (rand() - 0.5) * 0.95;
    x += Math.cos(angle);
    y += Math.sin(angle);
    const width = (1 - i / len) * strength + rand() * 0.22;
    for (let u = Math.floor(x) - 4; u < x + 5; u++)
      for (let v = Math.floor(y) - 4; v < y + 5; v++) {
        if (u < 0 || v < 0 || u >= size || v >= size) continue;
        const d = Math.hypot(u - x, v - y);
        const k = 3 * (u + v * size);
        wear[k] = Math.min(
          wear[k],
          clamp(255 - (Math.max(0, 1 - d / 1.65) * 186 + Math.max(0, 1 - d / 5.5) * 37) * width),
        );
      }
    if (branch && rand() < 0.017)
      slash(x, y, drift + (rand() > 0.5 ? 0.7 : -0.7), 30 + rand() * 55, width * 0.74, false);
  }
};
for (let j = 0; j < 8; j++)
  for (let i = 0; i < 8; i++) {
    const f = rand();
    if (f > 0.77) continue;
    slash(i * 256 + 128, j * 256 + 128, rand() * Math.PI * 2, 55 + rand() * 245, 0.9 + rand() * 0.6);
  }
for (let y = 0; y < size; y++)
  for (let x = 0; x < size; x++) {
    const k = (x + y * size) * 3;
    const u = ((x - size / 2) * 44) / size,
      v = ((y - size / 2) * 44) / size;
    const r = Math.hypot(u, v);
    const distance = Math.min(Math.abs((x % 256) - 128), Math.abs((y % 256) - 128));
    const joint = Math.max(0, 1 - distance / (1.7 + rand() * 0.7));
    const rubber = Math.max(0, 1 - Math.abs(Math.abs(v - u * u * 0.003) - 1.05) / 0.19);
    const wheel = u > -0.5 ? rubber * (0.27 + 0.65 * rand()) * Math.max(0, 1 - u / 21) : 0;
    const edge = Math.max(0, Math.min(1, (r - 20.1) / 1.8));
    wear[k] = clamp(wear[k] * (1 - joint * 0.58) * (1 - wheel * 0.31) * (1 - edge * rand() * 0.49));
    wear[k + 1] = clamp(240 - 105 * joint - 69 * wheel);
    wear[k + 2] = clamp(252 - 110 * edge);
  }
await Promise.all([write('aggregate', diff, 90), write('relief', nor, 90), write('weathering', wear, 94)]);
