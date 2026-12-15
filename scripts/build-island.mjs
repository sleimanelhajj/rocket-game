// node scripts/build-island.mjs. Runtime uses the authored height grid unchanged.
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
const path = 'public/assets/terrain/island-01';
const json = readFileSync(path + '.json');
const meta = JSON.parse(json);
const n = meta.verticesPerSide;
const count = n * n;
const height = readFileSync(path + '.u16');
const mask = readFileSync(path + '.masks.u8');
if (height.length !== count * 2 || mask.length !== count * 2) throw Error('Unexpected island dimensions');
const header = Buffer.alloc(4);
header.writeUInt32LE(json.length);
const coded = Buffer.alloc(3 * count);
const cell = (2 * meta.halfExtentM) / (n - 1);
const x = Math.round((meta.launchPad.x + meta.halfExtentM) / cell);
const z = Math.round((meta.launchPad.z + meta.halfExtentM) / cell);
const deposits = [[], [], [], []];
const read = (i) => (i < 0 ? 0 : height.readUInt16LE(i * 2));
for (let i = 0; i < count; i++) {
  // Store a reversible 2D prediction residual, low and high bytes in separate planes.
  const v = ((read(i) - read(i - 1) - read(i - n) + read(i - n - 1)) << 16) >> 16;
  const zig = (v << 1) ^ (v >> 31);
  coded[i] = zig;
  coded[i + count] = zig >> 8;
  coded[i + count * 2] = mask[2 * i];
  const d = Math.max(Math.abs((i % n) - x), Math.abs(Math.floor(i / n) - z));
  deposits[d <= 80 ? 0 : d <= 220 ? 1 : d <= 420 ? 2 : 3].push(mask[2 * i + 1]);
}
function save(name, values) {
  const file = gzipSync(values, { level: 9 });
  console.log(name, file.length);
  writeFileSync(path + '-' + name + '.gzbin', file);
}
save('contact', Buffer.concat([header, json, coded, Buffer.from(deposits[0])]));
for (let k = 1; k < 4; k++) save('surface-' + k, Buffer.from(deposits[k]));
