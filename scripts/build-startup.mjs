/**
 * Build the first-paint model and matching full-resolution texture upgrades from the same export.
 * Run from the project root. These are offline tools, kept out of the game dependency tree.
 *   npm install --prefix <temp> meshoptimizer@0.24.0 sharp@0.34.5
 *   node scripts/build-startup.mjs <temp>
 */
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

const require = createRequire(resolve(process.argv[2] ?? '.', 'package.json'));
const { MeshoptEncoder } = require('meshoptimizer');
const sharp = require('sharp');
await MeshoptEncoder.ready;

const model = readFileSync('public/assets/models/tomahawk.glb');
const end = 20 + model.readUInt32LE(12);
const gltf = JSON.parse(model.toString('utf8', 20, end));
const source = model.subarray(end + 8);
const views = gltf.bufferViews;
const meshopt = 'EXT_meshopt_compression';
const webp = 'EXT_texture_webp';
gltf.extensionsUsed = gltf.extensionsRequired = [meshopt, 'KHR_mesh_quantization', webp];

function original(index) {
  const { byteOffset = 0, byteLength } = views[index];
  return source.subarray(byteOffset, byteOffset + byteLength);
}

const chunks = [];
let offset = 0;
function append(data) {
  const range = { buffer: 0, byteOffset: offset, byteLength: data.length };
  const padding = (4 - (data.length % 4)) % 4;
  chunks.push(data, Buffer.alloc(padding));
  offset += data.length + padding;
  return range;
}

// The Blender export has one tightly packed view per accessor or image.
const used = [...gltf.accessors, ...gltf.images].map((entry) => entry.bufferView);
assert.equal(used.length, views.length);
assert.equal(new Set(used).size, views.length);
const textures = 'public/assets/textures/wx17';
mkdirSync(textures, { recursive: true });
const settings = {
  normal: [2048, 88, 95],
  orm: [1024, 85, 88],
  'base-color': [2048, 91, 95],
};
const upgrades = [];
for (const image of gltf.images) {
  const [size, quality, fullQuality] = settings[image.name];
  const input = sharp(original(image.bufferView));
  const options = { smartSubsample: true, effort: 4 };
  const preview = await input
    .clone()
    .resize(size, size)
    .webp({ ...options, quality })
    .toBuffer();
  image.mimeType = 'image/webp';
  views[image.bufferView] = append(preview);
  upgrades.push(
    input.webp({ ...options, quality: fullQuality }).toFile(textures + '/' + image.name + '.webp'),
  );
}
for (const texture of gltf.textures) {
  texture.extensions = { [webp]: { source: texture.source } };
  delete texture.source;
}

// The second, URI-less buffer describes the decoded layout for EXT_meshopt_compression.
// Keep the exact position, vertex color and index streams, including triangle order.
let decodedSize = 0;
function compress(index, semantic) {
  const accessor = gltf.accessors[index];
  const { count, bufferView } = accessor;
  const { target } = views[bufferView];
  const mode = semantic === 'indices' ? 'INDICES' : 'ATTRIBUTES';
  let bytes = original(bufferView);
  let filter = 'NONE';
  if (['NORMAL', 'TANGENT', 'TEXCOORD_0'].includes(semantic)) {
    assert.equal(accessor.componentType, 5126);
    const values = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4);
    accessor.normalized = true;
    if (semantic === 'TEXCOORD_0') {
      assert(values.every((v) => v >= 0 && v <= 1));
      accessor.componentType = 5123;
      bytes = new Uint8Array(Uint16Array.from(values, (x) => Math.round(x * 65535)).buffer);
    } else {
      const normal = semantic === 'NORMAL';
      const vectors = normal ? new Float32Array(count * 4) : values;
      if (normal) {
        for (let i = 0; i < count; i++) vectors.set(values.subarray(i * 3, i * 3 + 3), i * 4);
      }
      accessor.componentType = 5122;
      filter = 'OCTAHEDRAL';
      bytes = MeshoptEncoder.encodeFilterOct(vectors, count, 8, normal ? 11 : 10);
    }
  }
  const byteStride = bytes.length / count;
  const encoded = MeshoptEncoder.encodeGltfBuffer(bytes, count, byteStride, mode);
  views[bufferView] = {
    buffer: 1,
    byteOffset: decodedSize,
    byteLength: bytes.length,
    target,
    byteStride: mode === 'ATTRIBUTES' ? byteStride : undefined,
    extensions: { [meshopt]: { ...append(encoded), byteStride, count, mode, filter } },
  };
  decodedSize += Math.ceil(bytes.length / 4) * 4;
}

for (const mesh of gltf.meshes) {
  for (const primitive of mesh.primitives) {
    for (const [name, index] of Object.entries(primitive.attributes)) compress(index, name);
    compress(primitive.indices, 'indices');
  }
}
gltf.buffers = [
  { byteLength: offset },
  { byteLength: decodedSize, extensions: { [meshopt]: { fallback: true } } },
];

const json = Buffer.from(JSON.stringify(gltf));
const padded = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
const header = new Uint32Array([0x46546c67, 2, 28 + padded.length + offset, padded.length, 0x4e4f534a]);
const binary = new Uint32Array([offset, 0x004e4942]);
const output = Buffer.concat([Buffer.from(header.buffer), padded, Buffer.from(binary.buffer), ...chunks]);
writeFileSync('public/assets/models/wx17-start.glb', output);
console.log('Startup bytes, raw / gzip', output.length, gzipSync(output).length);
await Promise.all(upgrades);
